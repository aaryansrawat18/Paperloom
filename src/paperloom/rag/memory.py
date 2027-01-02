
import json
import logging

import redis

from paperloom.core.config import settings

logger = logging.getLogger(__name__)


def get_redis() -> redis.Redis:
    return redis.Redis.from_url(
        settings.redis_url,
        decode_responses=True,
        socket_connect_timeout=1,
        socket_timeout=1,
    )


def _key(workspace_id: str) -> str:
    return f"chat:{workspace_id}"  # one chat per workspace


def load_history(workspace_id: str) -> list[tuple[str, str]]:
    """Earlier messages, oldest first, as (role, text) for a LangChain prompt."""
    try:
        items = get_redis().lrange(_key(workspace_id), 0, -1)
        history = [tuple(json.loads(item)) for item in items]
    except (redis.RedisError, ValueError, TypeError) as error:
        logger.warning("Redis memory is not usable: %s", error)
        return []
    logger.info("Loaded %d earlier messages from Redis", len(history))
    return history


def remember(workspace_id: str, question: str, answer: str) -> None:
    key = _key(workspace_id)
    try:
        with get_redis().pipeline() as pipe:  # sent together
            pipe.rpush(key, json.dumps(["human", question]), json.dumps(["ai", answer]))
            pipe.ltrim(key, -2 * settings.chat_memory_turns, -1)  # keep the newest
            pipe.expire(key, settings.chat_memory_minutes * 60)
            pipe.execute()
    except (redis.RedisError, ValueError) as error:
        logger.warning("Redis is not available, so not remembered: %s", error)
        return
    logger.info("Exchange remembered in Redis")


# chat:lasdfj-asdfadf
# [
# -10["human", question],
# ["ai", answer],
# ["human", question],
# ["ai", answer],
# ["human", question],
# ["ai", answer],
# ["human", question],
# ["ai", answer],
#-2 ["human", question],
# -1 ["ai", answer],
# ]