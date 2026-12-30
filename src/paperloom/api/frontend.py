
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse

# Only our own scripts may run, because a page script could read the tokens.
# Styles may be inline: the mind map's drawing library needs that.
SECURITY_HEADERS = {
    "Content-Security-Policy": (
        "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
        "img-src 'self' data:; font-src 'self' data:; object-src 'none'; "
        "base-uri 'none'; frame-ancestors 'none'"
    ),
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
}


def serve_frontend(app: FastAPI, folder: str) -> None:
    """Call this after the API routes: it answers every other path."""
    root = Path(folder).resolve()
    if not (root / "index.html").is_file():
        return

    @app.get("/{path:path}", include_in_schema=False)
    def frontend(path: str) -> FileResponse:
        if path == "api" or path.startswith("api/"):
            raise HTTPException(404, "Not found")
        file = (root / path).resolve()
        if not (file.is_relative_to(root) and file.is_file()):
            # A page such as /workspaces/123/quiz: React works out what to show.
            file = root / "index.html"
        headers = dict(SECURITY_HEADERS)
        if file.name == "index.html":
            headers["Cache-Control"] = "no-cache"  # so a new deploy is picked up
        return FileResponse(file, headers=headers)
