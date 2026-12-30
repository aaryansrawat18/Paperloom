
import logging
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends
from langchain_qdrant import QdrantVectorStore
from pydantic import BaseModel, Field

from paperloom.agents.graph import ArtifactType, run_workflow
from paperloom.api.artifacts import load_material
from paperloom.api.dependencies import get_current_workspace, get_store
from paperloom.db import queries
from paperloom.core.tracing import tracing_config

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/generate", tags=["Generate (LangGraph)"])


class GenerateRequest(BaseModel):
    artifact_types: list[ArtifactType] = Field(min_length=1)
    # quiz options, ignored by the mind map
    difficulty: Literal["beginner", "intermediate", "advanced"] = "intermediate"
    question_count: int = Field(default=10, ge=1, le=20)


class Outcome(BaseModel):
    """One artifact's ID, or why there is none."""

    artifact_id: UUID | None = None
    error: str | None = None


class GenerateResponse(BaseModel):
    results: dict[str, Outcome]


@router.post("", response_model_exclude_none=True)
def generate(
    request: GenerateRequest,
    workspace: dict = Depends(get_current_workspace),
    store: QdrantVectorStore = Depends(get_store),
) -> GenerateResponse:
    _, blueprint = load_material(workspace["id"], store)
    logger.info("Starting the graph for: %s", ", ".join(request.artifact_types))
    results = run_workflow(
        str(workspace["id"]),
        request.artifact_types,
        request.model_dump(exclude={"artifact_types"}),
        store=store,
        blueprint=blueprint,
        config=tracing_config("generate", str(workspace["id"]))
    )

    outcomes = {}
    for name, result in results.items():
        if result.artifact is None:
            outcomes[name] = Outcome(error=result.error)
            continue
        title = getattr(result.artifact, "title", blueprint.title)
        saved = queries.save_artifact(
            workspace["id"], name, title, result.artifact.model_dump()
        )
        outcomes[name] = Outcome(artifact_id=saved["id"])
        logger.info("Saved the %s to PostgreSQL", name)
    return GenerateResponse(results=outcomes)
