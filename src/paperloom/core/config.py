from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    openrouter_api_key: str
    openrouter_text_model: str | None = None
    openrouter_vision_model: str | None = None
    openrouter_audio_model: str | None = None
    openrouter_embedding_model: str | None = None
    qdrant_url: str = "http://localhost:6333"
    qdrant_api_key: str | None = None

    database_url: str = "postgresql://paperloom:paperloom@localhost:5432/paperloom"
    s3_endpoint_url: str = "http://localhost:9000"
    s3_access_key: str = "paperloom"
    s3_secret_key: str = "paperloom-secret"
    s3_bucket: str = "paperloom"
    s3_region: str = ""  # empty for MinIO
    s3_addressing_style: str = ""
    max_upload_mb: int = 25  # the transcription endpoint's own limit
    max_sources_per_workspace: int = 20
    max_question_chars: int = 2000
    tavily_api_key: str | None = None
    max_web_chars: int = 200_000

    frontend_dir: str = "frontend/dist"

    redis_url: str = "redis://localhost:6379/0"
    chat_memory_turns: int = 5
    chat_memory_minutes: int = 30

    langfuse_public_key: str | None = None
    langfuse_secret_key: str | None = None
    langfuse_base_url: str = "https://cloud.langfuse.com"

    model_config = SettingsConfigDict(
        env_file=".env",  # relative to the folder you run commands from
        env_file_encoding="utf-8",
        extra="ignore",
    )


settings = Settings()