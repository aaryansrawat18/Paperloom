
import logging
import tempfile  # Class 4: two new imports
from collections.abc import Callable
from pathlib import Path
from uuid import NAMESPACE_URL, UUID, uuid5

from langchain_qdrant import QdrantVectorStore

from paperloom import storage
from paperloom.db import queries
from paperloom.ingestion.pipeline import index_content, ingest_file  # Class 4: index_content added to this import
from paperloom.multimodal.audio import AUDIO_EXTENSIONS
from paperloom.multimodal.document import DOCUMENT_TYPES
from paperloom.multimodal.image import IMAGE_TYPES
from paperloom.multimodal.structured import ExtractedContent  # Class 4: new import
from paperloom.rag.vector_store import delete_vectors

logger = logging.getLogger(__name__)

# extension -> source type
SOURCE_TYPES = {
    **{suffix: kind for suffix, (kind, _) in DOCUMENT_TYPES.items()},
    **{suffix: "image" for suffix in IMAGE_TYPES},
    **{suffix: "audio" for suffix in AUDIO_EXTENSIONS},
}


def source_id_for(workspace_id: UUID, filename: str) -> UUID:
    """The same file name in the same workspace is the same source."""
    return uuid5(NAMESPACE_URL, f"{workspace_id}/{filename}")

def add_source(workspace_id: UUID, path: Path, store: QdrantVectorStore) -> dict:
    """Index and save an uploaded file."""  # Class 4: docstring changed
    suffix = path.suffix.lower()
    source_id = source_id_for(workspace_id, path.name)
    return _save(  # Class 4: REPLACED: add_source now calls the shared _save. add_web_source and _save are new
        workspace_id,
        source_id,
        name=path.name,
        source_type=SOURCE_TYPES[suffix],
        path=path,
        # The file's own name plus a few characters of its source ID. They look
        # random but stay the same, so uploading again overwrites the stored copy.
        stored_name=f"{path.stem}-{source_id.hex[:6]}{suffix}",
        index=lambda: ingest_file(path, str(workspace_id), str(source_id), store),
        store=store,
    )


def add_web_source(
    workspace_id: UUID, page: ExtractedContent, store: QdrantVectorStore
) -> dict:
    """Index a web page, and keep the text that was extracted from it."""
    url = page.metadata["filename"]
    source_id = source_id_for(workspace_id, url)
    with tempfile.TemporaryDirectory() as folder:
        path = Path(folder) / "page.md"
        path.write_text(page.content, encoding="utf-8")
        return _save(
            workspace_id,
            source_id,
            name=url,
            source_type="web",
            path=path,
            stored_name=f"web-{source_id.hex[:6]}.md",
            index=lambda: index_content(page, str(workspace_id), str(source_id), store),
            store=store,
        )


def _save(
    workspace_id: UUID,
    source_id: UUID,
    *,
    name: str,
    source_type: str,
    path: Path,
    stored_name: str,
    index: Callable[[], object],
    store: QdrantVectorStore,
) -> dict:
    """The steps a file and a web page share. A failed new one leaves nothing."""
    prefix = f"{workspace_id}/{source_id}/"
    key = prefix + stored_name  # Class 4: new: the object key is built here
    is_new = queries.find_source(source_id, workspace_id) is None

    try:
        index() 
        storage.save_file(key, path)
        logger.info("Original saved to file storage")  
        source = queries.save_source(source_id, workspace_id, name, source_type, key)
    except Exception:
        logger.warning("Adding %s failed", name) 
        if is_new:  # a failed second attempt keeps the earlier version
            cleanups = (
                lambda: delete_vectors(store.client, str(workspace_id), str(source_id)),
                lambda: storage.delete_files(prefix),
            )
            for cleanup in cleanups:  # one failing must not stop the other
                try:
                    cleanup()
                except Exception:
                    logger.exception("Cleanup after %s failed", name)
        raise

    logger.info("Source recorded in PostgreSQL and old blueprint cleared")
    return source
