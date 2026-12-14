from dataclasses import dataclass
from urllib.parse import quote_plus, urljoin, urlparse

import feedparser
import httpx
import trafilatura
from duckduckgo_search import DDGS
from langchain_tavily import TavilySearch

from app.core.config import get_settings
from app.guardrails.validators import is_safe_public_url

MAX_PAGE_CHARS = 5500


@dataclass
class SearchSnippet:
    title: str
    url: str
    content: str
    source_type: str  # "tavily" | "ddg" | "news_rss" | "official_scrape"


async def search_company_web(company: str) -> list[SearchSnippet]:
    """Run targeted web searches (Tavily primary, DDG fallback) + Google News RSS."""
    settings = get_settings()
    snippets: list[SearchSnippet] = []

    queries = [
        f"{company} official website pricing product B2B B2C customers",
        f"{company} company size headquarters leadership team competitors",
    ]

    if settings.TAVILY_API_KEY:
        try:
            tavily = TavilySearch(
                max_results=4,
                tavily_api_key=settings.TAVILY_API_KEY,
            )
            for q in queries:
                res = await tavily.ainvoke({"query": q})
                items = res.get("results", []) if isinstance(res, dict) else []
                for item in items:
                    url = item.get("url", "")
                    if url:
                        snippets.append(
                            SearchSnippet(
                                title=item.get("title", ""),
                                url=url,
                                content=item.get("content", "")[:1500],
                                source_type="tavily",
                            )
                        )
        except Exception:
            # Fall back to DuckDuckGo if Tavily fails or exhausts credits
            snippets.extend(_ddg_search(queries))
    else:
        snippets.extend(_ddg_search(queries))

    # Add genuine recent news from Google News RSS (0 API credits)
    snippets.extend(await _fetch_google_news_rss(company))
    return snippets


def _ddg_search(queries: list[str]) -> list[SearchSnippet]:
    results: list[SearchSnippet] = []
    try:
        with DDGS() as ddgs:
            for q in queries:
                for r in ddgs.text(q, max_results=4):
                    url = r.get("href", "")
                    if url:
                        results.append(
                            SearchSnippet(
                                title=r.get("title", ""),
                                url=url,
                                content=r.get("body", "")[:1200],
                                source_type="ddg",
                            )
                        )
    except Exception:
        pass
    return results


async def _fetch_google_news_rss(company: str, limit: int = 4) -> list[SearchSnippet]:
    rss_url = f"https://news.google.com/rss/search?q={quote_plus(company)}&hl=en-US&gl=US&ceid=US:en"
    items: list[SearchSnippet] = []
    try:
        async with httpx.AsyncClient(timeout=8.0, follow_redirects=True) as client:
            resp = await client.get(rss_url)
            if resp.status_code != 200:
                return items
        feed = feedparser.parse(resp.text)
        for entry in feed.entries[:limit]:
            link = getattr(entry, "link", "")
            title = getattr(entry, "title", "")
            published = getattr(entry, "published", "")
            if link and title:
                items.append(
                    SearchSnippet(
                        title=title,
                        url=link,
                        content=f"News ({published}): {title}",
                        source_type="news_rss",
                    )
                )
    except Exception:
        pass
    return items


def select_candidate_urls(snippets: list[SearchSnippet], max_urls: int = 4) -> list[str]:
    """Pick up to max_urls high-signal pages (official home, pricing, about/team)."""
    urls: list[str] = []
    seen_roots: dict[str, int] = {}

    # Prioritize pricing/about/leadership/home URLs
    priority_keywords = ("pricing", "about", "team", "leadership", "solutions", "product")

    def _score(s: SearchSnippet) -> int:
        if s.source_type == "news_rss":
            return 0
        low = s.url.lower()
        score = 2
        if any(k in low for k in priority_keywords):
            score += 3
        if "linkedin.com" in low or "wikipedia.org" in low:
            score += 1
        return score

    for s in sorted(snippets, key=_score, reverse=True):
        if s.source_type == "news_rss":
            continue
        parsed = urlparse(s.url)
        root = parsed.netloc.lower()
        if seen_roots.get(root, 0) >= 2:
            continue
        if s.url not in urls and is_safe_public_url(s.url):
            urls.append(s.url)
            seen_roots[root] = seen_roots.get(root, 0) + 1
            # Also try official /pricing and /about on first primary domain
            if len(urls) == 1 and "linkedin.com" not in root and "wikipedia.org" not in root:
                base = f"{parsed.scheme}://{parsed.netloc}"
                for sub in ("/pricing", "/about"):
                    candidate = urljoin(base, sub)
                    if candidate not in urls and len(urls) < max_urls:
                        urls.append(candidate)
        if len(urls) >= max_urls:
            break
    return urls[:max_urls]


async def scrape_urls_markdown(urls: list[str]) -> list[SearchSnippet]:
    """Fetch public pages safely (SSRF-guarded) and extract clean text via trafilatura."""
    scraped: list[SearchSnippet] = []
    headers = {"User-Agent": "Mozilla/5.0 (compatible; CompanyResearchAgent/1.0)"}

    async with httpx.AsyncClient(
        timeout=10.0, follow_redirects=True, headers=headers
    ) as client:
        for url in urls:
            if not is_safe_public_url(url):
                continue
            try:
                resp = await client.get(url)
                if resp.status_code != 200 or "text/html" not in resp.headers.get(
                    "content-type", ""
                ):
                    continue
                extracted = trafilatura.extract(
                    resp.text,
                    include_comments=False,
                    include_tables=True,
                    output_format="markdown",
                )
                if extracted:
                    scraped.append(
                        SearchSnippet(
                            title=f"Scraped Page: {url}",
                            url=str(resp.url),
                            content=extracted[:MAX_PAGE_CHARS],
                            source_type="official_scrape",
                        )
                    )
            except Exception:
                continue
    return scraped
