from pathlib import Path

import psycopg
from psycopg.rows import dict_row

from paperloom.core.config import settings

SCHEMA_FILE = Path(__file__).with_name("schema.sql")

def get_connection() -> psycopg.Connection:
    return psycopg.connect(settings.database_url, row_factory=dict_row)


def create_tables() -> None:
    """Create any missing table."""
    with get_connection() as connection:
        connection.execute(SCHEMA_FILE.read_text(encoding="utf-8"))
