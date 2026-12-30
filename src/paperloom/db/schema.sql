CREATE TABLE IF NOT EXISTS workspaces (
    id                UUID PRIMARY KEY,
    name              TEXT NOT NULL,
    access_token_hash TEXT NOT NULL UNIQUE,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_accessed_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    expires_at        TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS sources (
    id           UUID PRIMARY KEY,
    workspace_id UUID NOT NULL REFERENCES workspaces (id),
    filename     TEXT NOT NULL,
    source_type  TEXT NOT NULL
        CHECK (source_type IN ('pdf', 'image', 'audio', 'text', 'docx', 'pptx', 'web')),
    storage_key  TEXT NOT NULL,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS artifacts (
    id            UUID PRIMARY KEY,
    workspace_id  UUID NOT NULL REFERENCES workspaces (id),
    artifact_type TEXT NOT NULL
        CHECK (artifact_type IN ('learning_blueprint', 'quiz', 'mind_map')),
    title         TEXT NOT NULL,
    content       JSONB NOT NULL,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS chat_messages (
    id           UUID PRIMARY KEY,
    workspace_id UUID NOT NULL REFERENCES workspaces (id),
    role         TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
    content      TEXT NOT NULL,
    sources      JSONB NOT NULL DEFAULT '[]',
    created_at   TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX IF NOT EXISTS sources_workspace ON sources (workspace_id);
CREATE UNIQUE INDEX IF NOT EXISTS artifacts_one_per_type
    ON artifacts (workspace_id, artifact_type);
CREATE INDEX IF NOT EXISTS chat_messages_workspace ON chat_messages (workspace_id);

ALTER TABLE sources DROP CONSTRAINT IF EXISTS sources_source_type_check;
ALTER TABLE sources ADD CONSTRAINT sources_source_type_check
    CHECK (source_type IN ('pdf', 'image', 'audio', 'text', 'docx', 'pptx', 'web'));