import logging

from langfuse import Langfuse
from langfuse.langchain import CallbackHandler

from paperloom.core.config import settings

logger = logging.getLogger(__name__)


def tracing_config(name: str, session_id: str | None = None) -> dict:
    """The LangChain config that sends a run to Langfuse, if its keys are set.

    Runs with the same session_id are grouped together: we pass the workspace ID.
    """
    if not (settings.langfuse_public_key and settings.langfuse_secret_key):
        return {}
    # The handler finds the keys here. Langfuse reuses one connection per key.
    try:
        Langfuse(
            public_key=settings.langfuse_public_key,
            secret_key=settings.langfuse_secret_key,
            base_url=settings.langfuse_base_url,
        )
        handler = CallbackHandler(public_key=settings.langfuse_public_key)
    except Exception as error:  # tracing is optional: carry on without it
        logger.warning("Tracing is off: %s", error)
        return {}
    return {
        "callbacks": [handler],
        "run_name": name,
        "metadata": {"langfuse_session_id": session_id},
    }
