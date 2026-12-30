from fastapi import APIRouter, Depends

from paperloom.api.artifacts import ArtifactResponse, get_or_404
from paperloom.api.dependencies import get_current_workspace

router = APIRouter(prefix="/api/quiz", tags=["Quiz"])

@router.get("")
def get_quiz(workspace: dict = Depends(get_current_workspace)) -> ArtifactResponse:
    return get_or_404(workspace["id"], "quiz")
