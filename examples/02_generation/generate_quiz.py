import sys

from paperloom.generation.blueprint import generate_blueprint
from paperloom.generation.quiz import generate_quiz
from paperloom.ingestion.pipeline import DEFAULT_WORKSPACE
from paperloom.rag.retriever import get_workspace_chunks

question_count = int(sys.argv[1]) if len(sys.argv) > 1 else 5

chunks = get_workspace_chunks(DEFAULT_WORKSPACE)
blueprint = generate_blueprint(chunks)
quiz = generate_quiz(blueprint, chunks, question_count)

print(quiz.model_dump_json(indent=2))