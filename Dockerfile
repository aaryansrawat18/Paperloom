# Stage 1: build the React app
FROM node:22-slim AS frontend
WORKDIR /frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# Stage 2: the Python runtime, which also serves the built frontend
FROM python:3.14-slim
COPY --from=ghcr.io/astral-sh/uv:0.13 /uv /usr/local/bin/uv
WORKDIR /app
ENV UV_PYTHON_DOWNLOADS=never UV_COMPILE_BYTECODE=1 PYTHONUNBUFFERED=1

# Libraries first: this layer is reused until the lock file changes.
COPY pyproject.toml uv.lock README.md ./
RUN uv sync --frozen --no-dev --no-install-project
COPY src ./src
RUN uv sync --frozen --no-dev
COPY --from=frontend /frontend/dist ./frontend/dist

# Run as an unprivileged user
RUN useradd --create-home app
USER app

# Railway sets $PORT; 8000 is the local default.
CMD ["sh", "-c", "exec .venv/bin/uvicorn paperloom.api.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
