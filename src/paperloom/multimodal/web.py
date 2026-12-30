import logging

from tavily import TavilyClient

from paperloom.core.config import settings
from paperloom.multimodal.structured import ExtractedContent

logger = logging.getLogger(__name__)

def read_url(url: str) -> ExtractedContent:
    """The text of one page. The URL stands in for a filename in citations."""
    logger.info("Asking Tavily to extract %s", url)
    client = TavilyClient(api_key=settings.tavily_api_key)
    response = client.extract(url, format="markdown")

    pages = response.get("results") or []
    text = (pages[0].get("raw_content") or "").strip() if pages else ""
    if not text:
        failed = response.get("failed_results") or []
        reason = failed[0].get("error") if failed else "it has no readable text"
        raise ValueError(f"Could not read that page: {reason}")

    if len(text) > settings.max_web_chars:
        logger.info("The page is long: keeping %d characters", settings.max_web_chars)
        text = text[: settings.max_web_chars]
    return ExtractedContent(
        source_type="web",
        title=pages[0].get("title") or url,
        content=text,
        metadata={"filename": url, "extraction_method": "tavily"},
    )
