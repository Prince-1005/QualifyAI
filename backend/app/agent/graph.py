from contextlib import nullcontext
import logging
from typing import TypedDict

from langchain_core.messages import HumanMessage, SystemMessage
from langchain_google_genai import ChatGoogleGenerativeAI
from langchain_groq import ChatGroq
from langgraph.graph import END, START, StateGraph

from app.agent.tools import (
    SearchSnippet,
    detect_country,
    scrape_urls_markdown,
    search_company_web,
    select_candidate_urls,
)
from app.core.config import get_settings
from app.db.models import CompanyBrief
from app.db.taxonomies import (
    INDUSTRY_CATEGORIES,
    INDUSTRY_SECTORS,
    INDUSTRY_TYPES,
    enrich_taxonomy_descriptions,
)
from app.guardrails.validators import normalize_domain_key, verify_citations

logger = logging.getLogger(__name__)


class ResearchState(TypedDict):
    company_input: str
    country: str
    snippets: list[SearchSnippet]
    collected_urls: set[str]
    brief: CompanyBrief | None
    violations: list[str]
    retries: int


SYSTEM_PROMPT = """You are an Autonomous Company Research & Qualification Analyst.
Your job is to extract a strictly grounded CompanyBrief from the provided web search snippets and scraped official pages.

STRICT RULES (Entity Disambiguation, Hallucination & Citation Guard):
1. ENTITY, SPELLING & COUNTRY MATCH: Verify that every source you use actually describes the exact target company (and target country when specified). NEVER substitute a similarly spelled or fuzzy-matched company (e.g., do NOT treat "ALLIUM CONSTUCTION" or "AURUM CONSTRUCTIONS" as "ALLUMUS Construction", and do NOT confuse an Indian "Private Limited" entity with a European, US, or UAE company). If the retrieved sources do not match the exact target company/country, mark fields as "Not found" with source_url="" and confidence="Not found".
2. ONLY use facts present in the provided sources. NEVER invent people, emails, revenue, employee counts, or URLs.
3. Every `source_url` MUST be copied verbatim from the provided `[URL: ...]` tags.
4. Set `confidence`:
   - "Verified": directly stated on an official company page, corporate registry (e.g., ZaubaCorp, TheCompanyCheck, Tofler, SEC), press release, or authoritative news article.
   - "Inferred": reasonably deduced from available evidence.
   - "Not found": information is missing or sources refer to a different entity (set value to "Not found" and source_url to "").
5. For `classification`: you MUST clearly determine whether the company is `B2B`, `B2C`, `Both`, or `Not found`.
   - Provide a crisp 1-2 sentence `rationale` explicitly explaining *why* it is B2B, B2C, or Both.
   - Provide at least 2 concrete `evidence` items (when available in sources) covering pricing model (e.g., per-seat/enterprise contracts vs. consumer subscriptions), product/solutions pages, target customer segments, or named client types, each with its exact `source_url` and `confidence`.
6. For `gst_number`: extract the official 15-character Indian GSTIN (or verified tax registration ID) ONLY if explicitly present in retrieved sources; otherwise set value="Not found", source_url="", confidence="Not found".
7. For `industry_sector`, `industry_category`, and `industry_type`:
   - `industry_sector`: pick the closest match from [{sectors_list}] (or a concise custom sector name if none fit) + a 1-sentence `description`.
   - `industry_category`: pick from [{categories_list}] (or a concise scale/category) + a 1-sentence `description`.
   - `industry_type`: pick from [{types_list}] (or a concise legal/ownership type) + a 1-sentence `description`.
8. For `representatives_hr`: extract publicly listed HR, recruiter, or official company representative contacts (`name`, `designation`, `mobile_number`, `email_id`, `source_url`, `confidence`). NEVER invent phone numbers or emails; set any missing sub-field to "Not found".
9. For `meeting_prep`: write 3 tailored discovery questions and 2 likely sales objections with suggested responses grounded in their business model.
10. For `interview_questions`: write 5 thoughtful questions a candidate can ask the interviewer about this specific company (covering its business model, sector trends, scale/growth, or role impact).
""".format(
    sectors_list=", ".join(INDUSTRY_SECTORS.keys()),
    categories_list=", ".join(INDUSTRY_CATEGORIES.keys()),
    types_list=", ".join(INDUSTRY_TYPES.keys()),
)


_langfuse_client = None


def _get_langfuse_client():
    """Lazily initialize the Langfuse v5 client from application settings, auto-detecting EU/US region if needed."""
    global _langfuse_client
    settings = get_settings()
    if not (settings.LANGFUSE_PUBLIC_KEY and settings.LANGFUSE_SECRET_KEY):
        return None
    if _langfuse_client is None:
        from langfuse import Langfuse

        candidates = [settings.LANGFUSE_HOST]
        if settings.LANGFUSE_HOST.rstrip("/") == "https://cloud.langfuse.com":
            candidates.append("https://us.cloud.langfuse.com")

        for host in candidates:
            try:
                client = Langfuse(
                    public_key=settings.LANGFUSE_PUBLIC_KEY,
                    secret_key=settings.LANGFUSE_SECRET_KEY,
                    base_url=host,
                    environment=settings.ENVIRONMENT,
                )
                if client.auth_check():
                    _langfuse_client = client
                    logger.info("Langfuse connected to %s", host)
                    break
            except Exception as exc:
                logger.warning("Langfuse auth_check failed for %s: %s", host, exc)
    return _langfuse_client


def _get_langfuse_callbacks() -> list:
    settings = get_settings()
    if not (settings.LANGFUSE_PUBLIC_KEY and settings.LANGFUSE_SECRET_KEY):
        return []
    try:
        client = _get_langfuse_client()
        if client is None:
            return []
        from langfuse.langchain import CallbackHandler

        handler = CallbackHandler(public_key=settings.LANGFUSE_PUBLIC_KEY)
        return [handler]
    except Exception as exc:
        logger.warning("Langfuse callback initialization failed: %s", exc)
        return []


def _langfuse_trace_scope(
    user_id: str | None,
    company: str,
    channel: str,
):
    """Context manager attaching user_id, trace_name, tags, and metadata in Langfuse."""
    client = _get_langfuse_client()
    if client is None:
        return nullcontext()
    try:
        from langfuse import propagate_attributes

        return propagate_attributes(
            user_id=user_id,
            trace_name="company-qualification-research",
            tags=[channel],
            metadata={"channel": channel, "company_query": company},
        )
    except Exception as exc:
        logger.warning("Langfuse propagate_attributes failed: %s", exc)
        return nullcontext()


def _flush_langfuse() -> None:
    client = _get_langfuse_client()
    if client is not None:
        try:
            client.flush()
        except Exception as exc:
            logger.warning("Langfuse flush failed: %s", exc)


def _build_structured_llm():
    settings = get_settings()
    if settings.GOOGLE_API_KEY:
        primary = ChatGoogleGenerativeAI(
            model=settings.GEMINI_MODEL,
            google_api_key=settings.GOOGLE_API_KEY,
            temperature=0.1,
        ).with_structured_output(CompanyBrief)

        if settings.GROQ_API_KEY:
            fallback = ChatGroq(
                model=settings.GROQ_MODEL,
                api_key=settings.GROQ_API_KEY,
                temperature=0.1,
            ).with_structured_output(CompanyBrief)
            return primary.with_fallbacks([fallback])
        return primary

    if settings.GROQ_API_KEY:
        return ChatGroq(
            model=settings.GROQ_MODEL,
            api_key=settings.GROQ_API_KEY,
            temperature=0.1,
        ).with_structured_output(CompanyBrief)

    raise RuntimeError(
        "No LLM API key configured. Set GOOGLE_API_KEY or GROQ_API_KEY in .env."
    )


async def search_node(state: ResearchState) -> dict:
    snippets = await search_company_web(
        state["company_input"], country=state.get("country", "")
    )
    urls = {s.url for s in snippets if s.url}
    return {"snippets": snippets, "collected_urls": urls}


async def scrape_node(state: ResearchState) -> dict:
    candidate_urls = select_candidate_urls(state["snippets"], max_urls=4)
    scraped = await scrape_urls_markdown(candidate_urls)
    all_snippets = list(state["snippets"]) + scraped
    urls = set(state["collected_urls"]) | {s.url for s in scraped if s.url}
    return {"snippets": all_snippets, "collected_urls": urls}


async def extract_node(state: ResearchState) -> dict:
    llm = _build_structured_llm()

    context_blocks = []
    for idx, s in enumerate(state["snippets"], start=1):
        context_blocks.append(
            f"--- SOURCE {idx} ({s.source_type}) ---\n"
            f"Title: {s.title}\n"
            f"[URL: {s.url}]\n"
            f"{s.content}\n"
        )

    retry_note = ""
    if state.get("violations"):
        retry_note = (
            "\nPREVIOUS AUDIT VIOLATIONS (FIX THESE):\n"
            + "\n".join(state["violations"])
            + "\nOnly cite exact [URL: ...] values from the sources above.\n"
        )

    target_country = detect_country(
        state["company_input"], state.get("country", "")
    )["label"]
    country_line = f"Target Country: {target_country}\n" if target_country else ""

    user_msg = (
        f"Target Company: {state['company_input']}\n"
        f"{country_line}"
        f"{retry_note}\n"
        f"SOURCES:\n{''.join(context_blocks)}"
    )

    brief: CompanyBrief = await llm.ainvoke(
        [SystemMessage(content=SYSTEM_PROMPT), HumanMessage(content=user_msg)]
    )
    if not brief.normalized_domain:
        brief.normalized_domain = normalize_domain_key(state["company_input"])
    return {"brief": brief, "retries": state.get("retries", 0) + 1}


async def verify_node(state: ResearchState) -> dict:
    brief = state["brief"]
    if brief is None:
        return {"violations": ["Empty brief"]}
    audited_brief, violations = verify_citations(brief, state["collected_urls"])
    audited_brief = enrich_taxonomy_descriptions(audited_brief)
    return {"brief": audited_brief, "violations": violations}


def _should_retry(state: ResearchState) -> str:
    if state.get("violations") and state.get("retries", 0) < 2:
        return "extract"
    return END


def build_research_graph():
    builder = StateGraph(ResearchState)
    builder.add_node("search", search_node)
    builder.add_node("scrape", scrape_node)
    builder.add_node("extract", extract_node)
    builder.add_node("verify", verify_node)

    builder.add_edge(START, "search")
    builder.add_edge("search", "scrape")
    builder.add_edge("scrape", "extract")
    builder.add_edge("extract", "verify")
    builder.add_conditional_edges("verify", _should_retry, {"extract": "extract", END: END})
    return builder.compile()


research_graph = build_research_graph()


async def run_company_research(
    company: str,
    country: str = "",
    user_id: str | None = None,
    channel: str = "web",
) -> tuple[CompanyBrief, set[str]]:
    callbacks = _get_langfuse_callbacks()
    config = {"callbacks": callbacks} if callbacks else {}
    initial_state: ResearchState = {
        "company_input": company,
        "country": country,
        "snippets": [],
        "collected_urls": set(),
        "brief": None,
        "violations": [],
        "retries": 0,
    }
    with _langfuse_trace_scope(user_id=user_id, company=company, channel=channel):
        final_state = await research_graph.ainvoke(initial_state, config=config)
    _flush_langfuse()
    brief = final_state["brief"]
    if brief is None:
        raise RuntimeError(f"Failed to generate brief for {company}")
    return brief, final_state["collected_urls"]


async def stream_company_research(
    company: str,
    country: str = "",
    user_id: str | None = None,
    channel: str = "web",
):
    """Stream real-time node progress events from the LangGraph pipeline."""
    callbacks = _get_langfuse_callbacks()
    config = {"callbacks": callbacks} if callbacks else {}
    initial_state: ResearchState = {
        "company_input": company,
        "country": country,
        "snippets": [],
        "collected_urls": set(),
        "brief": None,
        "violations": [],
        "retries": 0,
    }

    yield {
        "step": "search",
        "status": "running",
        "message": f"Searching live web & Google News RSS for {company}...",
    }

    final_brief: CompanyBrief | None = None
    collected_urls: set[str] = set()
    latest_violations: list[str] = []

    with _langfuse_trace_scope(user_id=user_id, company=company, channel=channel):
        async for event in research_graph.astream(
            initial_state, config=config, stream_mode="updates"
        ):
            for node_name, update in event.items():
                if node_name == "search":
                    snips = update.get("snippets", [])
                    count = len(snips)
                    by_src: dict[str, int] = {}
                    for s in snips:
                        by_src[s.source_type] = by_src.get(s.source_type, 0) + 1
                    breakdown = ", ".join(
                        f"{k}: {v}" for k, v in sorted(by_src.items())
                    )
                    detail_msg = (
                        f"Collected {count} matching results ({breakdown})."
                        if breakdown
                        else "Collected 0 matching results for this exact company name."
                    )
                    collected_urls |= set(update.get("collected_urls", set()))
                    yield {
                        "step": "search",
                        "status": "done",
                        "message": detail_msg,
                    }
                    yield {
                        "step": "scrape",
                        "status": "running",
                        "message": "Scraping official website pages (SSRF-guarded)...",
                    }
                elif node_name == "scrape":
                    scraped_total = len(update.get("collected_urls", set()))
                    collected_urls |= set(update.get("collected_urls", set()))
                    yield {
                        "step": "scrape",
                        "status": "done",
                        "message": f"Ready with {scraped_total} unique source URLs.",
                    }
                    yield {
                        "step": "extract",
                        "status": "running",
                        "message": "Analyzing B2B/B2C model, profile, competitors & meeting prep...",
                    }
                elif node_name == "extract":
                    final_brief = update.get("brief")
                    yield {
                        "step": "extract",
                        "status": "done",
                        "message": "Structured qualification brief generated.",
                    }
                    yield {
                        "step": "verify",
                        "status": "running",
                        "message": "Running citation & hallucination guardrails...",
                    }
                elif node_name == "verify":
                    final_brief = update.get("brief", final_brief)
                    latest_violations = update.get("violations", [])
                    if latest_violations:
                        yield {
                            "step": "verify",
                            "status": "done",
                            "message": f"Guardrail flagged {len(latest_violations)} unverified claim(s).",
                        }
                    else:
                        yield {
                            "step": "verify",
                            "status": "done",
                            "message": "All citations verified against retrieved sources.",
                        }

    _flush_langfuse()
    if final_brief is None:
        raise RuntimeError(f"Failed to generate brief for {company}")
    yield {
        "step": "_result",
        "status": "done",
        "brief": final_brief,
        "collected_urls": collected_urls,
    }
