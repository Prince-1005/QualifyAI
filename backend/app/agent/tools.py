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

COUNTRY_PROFILES: dict[str, dict[str, str]] = {
    "india": {
        "label": "India",
        "ddg_region": "in-en",
        "news_hl": "en-IN",
        "news_gl": "IN",
        "news_ceid": "IN:en",
        "registry_hint": "zaubacorp OR thecompanycheck OR tofler OR tracxn OR indiamart",
    },
    "united states": {
        "label": "United States",
        "ddg_region": "us-en",
        "news_hl": "en-US",
        "news_gl": "US",
        "news_ceid": "US:en",
        "registry_hint": "sec.gov OR crunchbase OR linkedin",
    },
    "united kingdom": {
        "label": "United Kingdom",
        "ddg_region": "uk-en",
        "news_hl": "en-GB",
        "news_gl": "GB",
        "news_ceid": "GB:en",
        "registry_hint": "companieshouse.gov.uk OR endole",
    },
    "canada": {
        "label": "Canada",
        "ddg_region": "ca-en",
        "news_hl": "en-CA",
        "news_gl": "CA",
        "news_ceid": "CA:en",
        "registry_hint": "ised-isde.canada.ca OR opencorporates",
    },
    "australia": {
        "label": "Australia",
        "ddg_region": "au-en",
        "news_hl": "en-AU",
        "news_gl": "AU",
        "news_ceid": "AU:en",
        "registry_hint": "abr.business.gov.au OR asic.gov.au",
    },
    "germany": {
        "label": "Germany",
        "ddg_region": "de-de",
        "news_hl": "de",
        "news_gl": "DE",
        "news_ceid": "DE:de",
        "registry_hint": "unternehmensregister OR northdata",
    },
    "france": {
        "label": "France",
        "ddg_region": "fr-fr",
        "news_hl": "fr",
        "news_gl": "FR",
        "news_ceid": "FR:fr",
        "registry_hint": "pappers.fr OR societe.com",
    },
    "singapore": {
        "label": "Singapore",
        "ddg_region": "sg-en",
        "news_hl": "en-SG",
        "news_gl": "SG",
        "news_ceid": "SG:en",
        "registry_hint": "acra OR recordowl OR sgpbusiness",
    },
    "united arab emirates": {
        "label": "United Arab Emirates",
        "ddg_region": "xa-en",
        "news_hl": "en-AE",
        "news_gl": "AE",
        "news_ceid": "AE:en",
        "registry_hint": "zawya OR linkedin",
    },
}


def detect_country(company: str, explicit_country: str = "") -> dict[str, str]:
    """Resolve target country from explicit input or corporate legal suffix."""
    cleaned = explicit_country.strip().lower()
    if cleaned:
        if cleaned in COUNTRY_PROFILES:
            return COUNTRY_PROFILES[cleaned]
        return {
            "label": explicit_country.strip(),
            "ddg_region": "wt-wt",
            "news_hl": "en-US",
            "news_gl": "US",
            "news_ceid": "US:en",
            "registry_hint": "",
        }

    low = company.lower()
    if any(
        tok in low
        for tok in (
            "private limited",
            "pvt ltd",
            "pvt. ltd",
            "(india)",
            " india",
        )
    ):
        return COUNTRY_PROFILES["india"]
    if any(tok in low for tok in (" llc", " inc", " corp")):
        return COUNTRY_PROFILES["united states"]
    if any(tok in low for tok in (" plc", " uk")):
        return COUNTRY_PROFILES["united kingdom"]

    return {
        "label": "",
        "ddg_region": "wt-wt",
        "news_hl": "en-US",
        "news_gl": "US",
        "news_ceid": "US:en",
        "registry_hint": "",
    }


@dataclass
class SearchSnippet:
    title: str
    url: str
    content: str
    source_type: str  # "tavily" | "ddg" | "news_rss" | "official_scrape"


async def search_company_web(
    company: str, country: str = ""
) -> list[SearchSnippet]:
    """Run country-aware web searches (Tavily + regional DDG) + Google News RSS."""
    settings = get_settings()
    profile = detect_country(company, country)
    country_label = profile["label"]
    snippets: list[SearchSnippet] = []

    country_suffix = f" {country_label}" if country_label else ""
    queries = [
        f'"{company}"{country_suffix} official website products services',
        f'"{company}"{country_suffix} headquarters directors size competitors',
    ]

    # When a country/registry context is known (e.g., Indian Private Limited),
    # run regional exact-quote DDG search FIRST so local registry & .in pages
    # are prioritized ahead of foreign global matches.
    if country_label:
        reg_queries = [f'"{company}"']
        if profile["registry_hint"]:
            reg_queries.append(f'"{company}" ({profile["registry_hint"]})')
        snippets.extend(
            _ddg_search(reg_queries, region=profile["ddg_region"], max_results=5)
        )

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
            snippets.extend(_ddg_search(queries, region=profile["ddg_region"]))
    else:
        snippets.extend(_ddg_search(queries, region=profile["ddg_region"]))

    # Deduplicate snippets by normalized URL
    seen_urls: set[str] = set()
    deduped: list[SearchSnippet] = []
    for s in snippets:
        norm = s.url.rstrip("/")
        if norm and norm not in seen_urls:
            seen_urls.add(norm)
            deduped.append(s)

    # Add genuine recent news from Google News RSS (0 API credits)
    deduped.extend(await _fetch_google_news_rss(company, profile=profile))
    return deduped


def _ddg_search(
    queries: list[str], region: str = "wt-wt", max_results: int = 4
) -> list[SearchSnippet]:
    results: list[SearchSnippet] = []
    try:
        with DDGS() as ddgs:
            for q in queries:
                for r in ddgs.text(q, region=region, max_results=max_results):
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


async def _fetch_google_news_rss(
    company: str, profile: dict[str, str] | None = None, limit: int = 4
) -> list[SearchSnippet]:
    prof = profile or COUNTRY_PROFILES["united states"]
    q = f'"{company}" {prof["label"]}'.strip()
    rss_url = (
        f"https://news.google.com/rss/search?q={quote_plus(q)}"
        f"&hl={prof['news_hl']}&gl={prof['news_gl']}&ceid={prof['news_ceid']}"
    )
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
    """Pick up to max_urls high-signal pages (official home, pricing, about/team, registry)."""
    urls: list[str] = []
    seen_roots: dict[str, int] = {}

    priority_keywords = (
        "pricing",
        "about",
        "team",
        "leadership",
        "solutions",
        "product",
        "zaubacorp",
        "thecompanycheck",
        "tofler",
    )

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
            if (
                len(urls) == 1
                and "linkedin.com" not in root
                and "wikipedia.org" not in root
                and "zaubacorp.com" not in root
                and "thecompanycheck.com" not in root
            ):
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
