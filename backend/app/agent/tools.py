from dataclasses import dataclass
import logging
import re
from urllib.parse import quote_plus, urljoin, urlparse

import feedparser
import httpx
import trafilatura
from duckduckgo_search import DDGS
from langchain_tavily import TavilySearch

from app.core.config import get_settings
from app.guardrails.validators import is_safe_public_url

logger = logging.getLogger(__name__)
MAX_PAGE_CHARS = 5500

COUNTRY_PROFILES: dict[str, dict] = {
    "india": {
        "label": "India",
        "ddg_region": "in-en",
        "serper_gl": "in",
        "news_hl": "en-IN",
        "news_gl": "IN",
        "news_ceid": "IN:en",
        "registry_hint": "zaubacorp OR thecompanycheck OR tofler OR tracxn OR indiamart",
        "registry_domains": [
            "thecompanycheck.com",
            "zaubacorp.com",
            "tofler.in",
            "tracxn.com",
            "falconebiz.com",
            "indiamart.com",
        ],
    },
    "united states": {
        "label": "United States",
        "ddg_region": "us-en",
        "serper_gl": "us",
        "news_hl": "en-US",
        "news_gl": "US",
        "news_ceid": "US:en",
        "registry_hint": "sec.gov OR crunchbase OR linkedin",
        "registry_domains": ["sec.gov", "crunchbase.com", "linkedin.com"],
    },
    "united kingdom": {
        "label": "United Kingdom",
        "ddg_region": "uk-en",
        "serper_gl": "gb",
        "news_hl": "en-GB",
        "news_gl": "GB",
        "news_ceid": "GB:en",
        "registry_hint": "companieshouse.gov.uk OR endole",
        "registry_domains": ["find-and-update.company-information.service.gov.uk", "endole.co.uk"],
    },
    "canada": {
        "label": "Canada",
        "ddg_region": "ca-en",
        "serper_gl": "ca",
        "news_hl": "en-CA",
        "news_gl": "CA",
        "news_ceid": "CA:en",
        "registry_hint": "ised-isde.canada.ca OR opencorporates",
        "registry_domains": [],
    },
    "australia": {
        "label": "Australia",
        "ddg_region": "au-en",
        "serper_gl": "au",
        "news_hl": "en-AU",
        "news_gl": "AU",
        "news_ceid": "AU:en",
        "registry_hint": "abr.business.gov.au OR asic.gov.au",
        "registry_domains": [],
    },
    "germany": {
        "label": "Germany",
        "ddg_region": "de-de",
        "serper_gl": "de",
        "news_hl": "de",
        "news_gl": "DE",
        "news_ceid": "DE:de",
        "registry_hint": "unternehmensregister OR northdata",
        "registry_domains": [],
    },
    "france": {
        "label": "France",
        "ddg_region": "fr-fr",
        "serper_gl": "fr",
        "news_hl": "fr",
        "news_gl": "FR",
        "news_ceid": "FR:fr",
        "registry_hint": "pappers.fr OR societe.com",
        "registry_domains": [],
    },
    "singapore": {
        "label": "Singapore",
        "ddg_region": "sg-en",
        "serper_gl": "sg",
        "news_hl": "en-SG",
        "news_gl": "SG",
        "news_ceid": "SG:en",
        "registry_hint": "acra OR recordowl OR sgpbusiness",
        "registry_domains": [],
    },
    "united arab emirates": {
        "label": "United Arab Emirates",
        "ddg_region": "xa-en",
        "serper_gl": "ae",
        "news_hl": "en-AE",
        "news_gl": "AE",
        "news_ceid": "AE:en",
        "registry_hint": "zawya OR linkedin",
        "registry_domains": [],
    },
}


def detect_country(company: str, explicit_country: str = "") -> dict:
    """Resolve target country from explicit input or corporate legal suffix."""
    cleaned = explicit_country.strip().lower()
    if cleaned:
        if cleaned in COUNTRY_PROFILES:
            return COUNTRY_PROFILES[cleaned]
        return {
            "label": explicit_country.strip(),
            "ddg_region": "wt-wt",
            "serper_gl": "us",
            "news_hl": "en-US",
            "news_gl": "US",
            "news_ceid": "US:en",
            "registry_hint": "",
            "registry_domains": [],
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
        "serper_gl": "us",
        "news_hl": "en-US",
        "news_gl": "US",
        "news_ceid": "US:en",
        "registry_hint": "",
        "registry_domains": [],
    }


GENERIC_CORP_TOKENS = {
    "private",
    "limited",
    "pvt",
    "ltd",
    "llp",
    "inc",
    "corp",
    "llc",
    "plc",
    "co",
    "company",
    "group",
    "india",
    "construction",
    "constructions",
    "solutions",
    "services",
    "technologies",
    "technology",
    "systems",
    "enterprises",
    "industries",
    "infra",
    "infrastructure",
}


def _extract_brand_tokens(company: str) -> list[str]:
    """Return distinctive lowercase tokens (e.g., 'allumus', 'jbp', 'trenchless')."""
    tokens = re.findall(r"[a-z0-9]+", company.lower())
    distinctive = [t for t in tokens if len(t) >= 2 and t not in GENERIC_CORP_TOKENS]
    return distinctive or [t for t in tokens if len(t) >= 2]


def _snippet_matches_brand(snippet: "SearchSnippet", brand_tokens: list[str]) -> bool:
    """Keep snippet only if the primary distinctive brand token appears in title/URL/content."""
    if not brand_tokens:
        return True
    haystack = f"{snippet.title} {snippet.url} {snippet.content}".lower()
    # Primary token (first distinctive word, e.g., 'allumus' or 'jbp') must match
    return brand_tokens[0] in haystack
@dataclass
class SearchSnippet:
    title: str
    url: str
    content: str
    source_type: str  # "serper" | "tavily" | "ddg" | "news_rss" | "official_scrape"


async def _serper_search(
    queries: list[str], api_key: str, gl: str = "us", num: int = 5
) -> list[SearchSnippet]:
    """Official Google SERP API (serper.dev) — never blocked on cloud datacenter IPs."""
    results: list[SearchSnippet] = []
    headers = {"X-API-KEY": api_key, "Content-Type": "application/json"}
    async with httpx.AsyncClient(timeout=10.0) as client:
        for q in queries:
            try:
                resp = await client.post(
                    "https://google.serper.dev/search",
                    headers=headers,
                    json={"q": q, "gl": gl, "num": num},
                )
                if resp.status_code != 200:
                    logger.warning("Serper returned HTTP %s for %s", resp.status_code, q)
                    continue
                for item in resp.json().get("organic", []):
                    url = item.get("link", "")
                    if url:
                        results.append(
                            SearchSnippet(
                                title=item.get("title", ""),
                                url=url,
                                content=item.get("snippet", "")[:1500],
                                source_type="serper",
                            )
                        )
            except Exception as exc:
                logger.warning("Serper search failed for %s: %s", q, exc)
    return results


async def _serpapi_search(
    queries: list[str], api_key: str, gl: str = "us", num: int = 5
) -> list[SearchSnippet]:
    """Official Google SERP API (serpapi.com) — never blocked on cloud datacenter IPs."""
    results: list[SearchSnippet] = []
    async with httpx.AsyncClient(timeout=12.0) as client:
        for q in queries:
            try:
                resp = await client.get(
                    "https://serpapi.com/search.json",
                    params={
                        "q": q,
                        "gl": gl,
                        "hl": "en",
                        "num": num,
                        "api_key": api_key,
                    },
                )
                if resp.status_code != 200:
                    logger.warning("SerpApi returned HTTP %s for %s", resp.status_code, q)
                    continue
                for item in resp.json().get("organic_results", []):
                    url = item.get("link", "")
                    if url:
                        results.append(
                            SearchSnippet(
                                title=item.get("title", ""),
                                url=url,
                                content=item.get("snippet", "")[:1500],
                                source_type="serper",
                            )
                        )
            except Exception as exc:
                logger.warning("SerpApi search failed for %s: %s", q, exc)
    return results


async def search_company_web(
    company: str, country: str = ""
) -> list[SearchSnippet]:
    """Run country-aware web searches (Serper + Tavily + regional DDG fallback) + Google News RSS."""
    settings = get_settings()
    profile = detect_country(company, country)
    country_label = profile["label"]
    snippets: list[SearchSnippet] = []

    country_suffix = f" {country_label}" if country_label else ""
    queries = [
        f'"{company}"{country_suffix} official website products services GSTIN',
        f'"{company}"{country_suffix} headquarters directors HR contact email',
    ]

    # 1. Official Google SERP via Serper.dev or SerpApi.com (never blocked on Render)
    serp_queries = [f'"{company}"']
    if country_label:
        serp_queries.append(f'"{company}" {country_label}')
    if settings.SERPER_API_KEY:
        snippets.extend(
            await _serper_search(
                serp_queries,
                api_key=settings.SERPER_API_KEY,
                gl=profile["serper_gl"],
                num=5,
            )
        )
    if settings.resolved_serpapi_key:
        snippets.extend(
            await _serpapi_search(
                serp_queries,
                api_key=settings.resolved_serpapi_key,
                gl=profile["serper_gl"],
                num=5,
            )
        )

    # 2. Official Tavily API (with include_domains targeting regional corporate registries)
    if settings.TAVILY_API_KEY:
        reg_domains = profile.get("registry_domains") or []
        if country_label and reg_domains:
            try:
                tavily_reg = TavilySearch(
                    max_results=4,
                    tavily_api_key=settings.TAVILY_API_KEY,
                    include_domains=reg_domains,
                )
                res = await tavily_reg.ainvoke({"query": f'"{company}"'})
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
            except Exception as exc:
                logger.warning("Tavily registry search failed: %s", exc)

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
        except Exception as exc:
            logger.warning("Tavily search failed: %s", exc)

    # 3. Regional DuckDuckGo fallback (only if neither Serper nor SerpApi returned matches)
    has_google_serp = bool(settings.SERPER_API_KEY or settings.resolved_serpapi_key)
    if len(snippets) < 3 or (country_label and not has_google_serp):
        reg_queries = [f'"{company}"{country_suffix}']
        if profile["registry_hint"]:
            reg_queries.append(f'"{company}" ({profile["registry_hint"]})')
        snippets.extend(
            _ddg_search(reg_queries, region=profile["ddg_region"], max_results=5)
        )

    # Deduplicate snippets by normalized URL and filter out mismatched lookalike entities
    brand_tokens = _extract_brand_tokens(company)
    seen_urls: set[str] = set()
    deduped: list[SearchSnippet] = []
    for s in snippets:
        norm = s.url.rstrip("/")
        if not norm or norm in seen_urls:
            continue
        if not _snippet_matches_brand(s, brand_tokens):
            continue
        seen_urls.add(norm)
        deduped.append(s)

    # 4. Genuine recent news from Google News RSS (0 API credits)
    for news_item in await _fetch_google_news_rss(company, profile=profile):
        if _snippet_matches_brand(news_item, brand_tokens):
            deduped.append(news_item)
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
    except Exception as exc:
        logger.warning("DuckDuckGo search failed (region=%s): %s", region, exc)
    return results


async def _fetch_google_news_rss(
    company: str, profile: dict | None = None, limit: int = 4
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
        "contact",
        "careers",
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
        if s.source_type == "serper":
            score += 2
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
                for sub in ("/pricing", "/about", "/contact"):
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
