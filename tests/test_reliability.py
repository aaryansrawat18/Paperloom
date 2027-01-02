import os
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest import mock
from uuid import uuid4

os.environ.setdefault("OPENROUTER_API_KEY", "test")

import httpx
import openai
from fastapi.testclient import TestClient
from langchain_core.documents import Document
from langchain_core.embeddings import DeterministicFakeEmbedding
from langchain_core.exceptions import OutputParserException
from langchain_core.runnables import RunnableLambda
from qdrant_client import QdrantClient
from tavily import errors as tavily_errors

from paperloom.api import artifacts, dependencies, main, uploads
from paperloom.core import llm, tracing
from paperloom.core.config import settings
from paperloom.generation import blueprint, mind_map, quiz
from paperloom.generation.material import InvalidArtifactError, limit_chunks
from paperloom.ingestion.pipeline import index_content
from paperloom.multimodal import audio
from paperloom.multimodal.structured import ExtractedContent
from paperloom.rag import answer, memory, vector_store
from paperloom.rag.retriever import get_workspace_chunks

CHUNK = Document(page_content="Pods run.", metadata={"source_id": "s", "filename": "f"})
OUTLINE = blueprint.LearningBlueprint(title="T", topics=[])


def content(text, kind="text"):
    return ExtractedContent(source_type=kind, title="t", content=text, metadata={"filename": "f"})


def model_returning(module, value):
    return mock.patch.object(module, "get_structured_model", lambda _: RunnableLambda(lambda _: value))


class Reliability(unittest.TestCase):
    def setUp(self):
        self.store = vector_store.get_vector_store(
            QdrantClient(":memory:"), DeterministicFakeEmbedding(size=8)
        )

    def test_empty_replacement_keeps_old_version(self):
        index_content(content("hello"), "w", "s", self.store)
        for empty in (content(" \x00 "), content("[0s-5s]", "audio")):
            with self.assertRaises(ValueError):
                index_content(empty, "w", "s", self.store)
        self.assertEqual(len(get_workspace_chunks("w", self.store)), 1)

    def test_existing_collection_needs_no_embedding(self):
        embeddings = mock.Mock(spec=DeterministicFakeEmbedding)
        vector_store.get_vector_store(self.store.client, embeddings)
        self.assertEqual(embeddings.mock_calls, [])

    def test_failed_cleanup_keeps_original_error(self):
        with (
            mock.patch.object(uploads.queries, "find_source", return_value=None),
            mock.patch.object(uploads, "ingest_file", side_effect=ValueError("bad")),
            mock.patch.object(uploads, "delete_vectors", side_effect=OSError),
            mock.patch.object(uploads.storage, "delete_files") as delete_files,
            self.assertLogs(uploads.logger),
            self.assertRaisesRegex(ValueError, "bad"),
        ):
            uploads.add_source(uuid4(), Path("a.txt"), self.store)
        delete_files.assert_called_once()

    def test_audio_falls_back_to_plain_json(self):
        client = mock.Mock()
        rejected = openai.BadRequestError(
            "no", response=httpx.Response(400, request=httpx.Request("POST", "http://x")), body=None
        )
        client.audio.transcriptions.create.side_effect = [rejected, SimpleNamespace(text="hi")]
        with (
            tempfile.TemporaryDirectory() as folder,
            mock.patch.object(settings, "openrouter_audio_model", "m"),
            mock.patch.object(audio, "get_openrouter_client", return_value=client),
        ):
            path = Path(folder) / "a.mp3"
            path.write_bytes(b"x")
            self.assertEqual(audio.read_audio(path).content, "hi")

    def test_generated_output_is_checked(self):
        question = quiz.QuizQuestion(
            question="q", options=list("abcd"), correct_answer="a", explanation="e", source_ids=["s"]
        )
        cases = [
            (quiz, quiz.Quiz(title="t", questions=[]), lambda: quiz.generate_quiz(OUTLINE, [CHUNK])),
            (blueprint, OUTLINE, lambda: blueprint.generate_blueprint([CHUNK])),
            (mind_map, mind_map.MindMap(mermaid=" "), lambda: mind_map.generate_mind_map(OUTLINE)),
        ]
        for module, value, run in cases:
            with model_returning(module, value), self.assertRaises(InvalidArtifactError):
                run()
        with model_returning(quiz, quiz.Quiz(title="t", questions=[question] * 3)):
            self.assertEqual(len(quiz.generate_quiz(OUTLINE, [CHUNK], 2).questions), 2)
        self.assertEqual(len(limit_chunks([Document(page_content="")])), 1)

    def test_optional_parts_degrade(self):
        with (
            mock.patch.object(artifacts.queries, "find_artifact", return_value={"content": {}}),
            mock.patch.object(memory, "get_redis") as get_redis,
            mock.patch.object(settings, "langfuse_public_key", "p"),
            mock.patch.object(settings, "langfuse_secret_key", "s"),
            mock.patch.object(tracing, "Langfuse", side_effect=RuntimeError),
            mock.patch.object(answer, "rewrite_question", side_effect=OutputParserException("x")),
            self.assertLogs("paperloom"),
        ):
            get_redis.return_value.lrange.return_value = ["not json"]
            self.assertIsNone(artifacts.find_blueprint(uuid4()))
            self.assertEqual(memory.load_history("w"), [])
            self.assertEqual(tracing.tracing_config("chat"), {})
            result = answer.answer_question("q", "w", store=self.store, history=[("human", "a")])
            self.assertEqual(result.answer, answer.NO_EVIDENCE)

    def test_timeouts_are_set(self):
        self.assertEqual(llm.get_chat_model("m").request_timeout, 300_000)
        with mock.patch.object(settings, "openrouter_embedding_model", "m"):
            self.assertEqual(vector_store.get_embeddings().request_timeout, 60)

    def test_outages_return_503(self):
        overrides = main.app.dependency_overrides
        self.addCleanup(overrides.clear)
        client = TestClient(main.app, raise_server_exceptions=False)
        for error in (ConnectionError("down"), tavily_errors.TimeoutError(30)):
            def fail(error=error):
                raise error

            overrides[dependencies.get_current_workspace] = fail
            with self.assertLogs(main.logger, "ERROR"):
                self.assertEqual(client.get("/api/sources").status_code, 503)


if __name__ == "__main__":
    unittest.main()
