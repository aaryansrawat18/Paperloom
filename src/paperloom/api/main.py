import logging
import time
from contextlib import asynccontextmanager
from pathlib import Path

import psycopg
from boto3.exceptions import Boto3Error
from botocore.exceptions import BotoCoreError, ClientError
from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse, JSONResponse
from langchain_core.exceptions import OutputParserException
from qdrant_client.http.exceptions import ApiException as QdrantError
from tavily import errors as tavily_errors

from paperloom.api.routes import workspaces, sources, chat, generate, quizzes, mind_maps
from paperloom.db.connection import create_tables
from paperloom.generation.quiz import InvalidArtifactError

from paperloom.api.frontend import serve_frontend 
from paperloom.core.config import settings

# Show our own INFO messages; other libraries stay at warnings only.
logging.basicConfig(
    format="%(asctime)s %(levelname)-7s %(name)s | %(message)s", datefmt="%H:%M:%S"
)
logging.getLogger("paperloom").setLevel(logging.INFO)
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Runs once when the server starts, before the first request."""
    create_tables()
    logger.info("Database tables are ready")
    yield


app = FastAPI(title="Paperloom", lifespan=lifespan)

for module in (workspaces, sources, chat, generate, quizzes, mind_maps):
    app.include_router(module.router)

@app.middleware("http")
async def log_request(request: Request, call_next):
    """Mark where each request starts and ends in the log."""
    start = time.perf_counter()
    logger.info("--> %s %s", request.method, request.url.path)
    response = await call_next(request)
    seconds = time.perf_counter() - start
    logger.info("<-- %s in %.2fs", response.status_code, seconds)
    return response


@app.get("/api/health", tags=["Health"])
def health() -> dict[str, str]:
    """The API is running. This does not check the databases."""
    return {"status": "ok"}

serve_frontend(app, settings.frontend_dir) 

# --- errors: a clear message for the client, the details in the server log ------


def error_response(status: int, message: str) -> JSONResponse:
    return JSONResponse(status_code=status, content={"detail": message})


# Both are kinds of ValueError, so they need handlers of their own.
@app.exception_handler(InvalidArtifactError)
@app.exception_handler(OutputParserException)
def bad_model_answer(request: Request, error: Exception) -> JSONResponse:
    logger.warning("Unusable model answer: %s", error)
    return error_response(502, "The model's answer was not usable. Try again.")


@app.exception_handler(ValueError)
def bad_input(request: Request, error: ValueError) -> JSONResponse:
    """The readers and generators raise ValueError with a message for the user."""
    return error_response(400, str(error))


@app.exception_handler(psycopg.OperationalError)
@app.exception_handler(BotoCoreError)
@app.exception_handler(ClientError)
@app.exception_handler(Boto3Error)
@app.exception_handler(QdrantError)
@app.exception_handler(ConnectionError)
def storage_down(request: Request, error: Exception) -> JSONResponse:
    logger.error("Database or storage error: %s", error)
    return error_response(503, "The database or file storage is not available.")


@app.exception_handler(tavily_errors.UsageLimitExceededError)
@app.exception_handler(tavily_errors.ForbiddenError)
@app.exception_handler(tavily_errors.InvalidAPIKeyError)
@app.exception_handler(tavily_errors.TimeoutError)
def web_down(request: Request, error: Exception) -> JSONResponse:
    logger.error("Web extraction error: %s", error)
    return error_response(503, "Web links are not available right now. Try again later.")


@app.exception_handler(Exception)
def unexpected(request: Request, error: Exception) -> JSONResponse:
    """Model providers and Qdrant fail in many ways. The server logs the trace."""
    return error_response(502, "A service the app depends on failed. Try again.")


# --- the React app ---------------------------------------------------------------
# The Docker image puts the built frontend in frontend/dist. In local development
# that folder is absent and Vite serves the app, so nothing is mounted. This must
# stay the last route: it answers every GET that nothing above matched.

FRONTEND_DIR = Path(__file__).resolve().parents[3] / "frontend" / "dist"

if (FRONTEND_DIR / "index.html").is_file():

    @app.get("/{path:path}", include_in_schema=False)
    def frontend(path: str) -> FileResponse:
        if path == "api" or path.startswith("api/"):
            raise HTTPException(404, "Not found")
        file = (FRONTEND_DIR / path).resolve()
        # A real built file (JS, CSS, icons) is served as is, and never one outside dist.
        if path and file.is_file() and file.is_relative_to(FRONTEND_DIR):
            return FileResponse(file)
        # Anything else is a page of the single-page app: let the router handle it.
        return FileResponse(FRONTEND_DIR / "index.html")
