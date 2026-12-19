import asyncio
from datetime import datetime, timedelta, timezone
from uuid import uuid4

from bson import ObjectId
from fastapi import HTTPException, status

from app.agent.graph import run_company_research, stream_company_research
from app.core.config import get_settings
from app.db.models import ChannelType, CompanyBrief, HistoryRecordOut
from app.db.mongodb import get_db
from app.guardrails.validators import normalize_domain_key, sanitize_company_input


async def _enforce_daily_quota(user_id: str) -> None:
    settings = get_settings()
    db = get_db()
    since = datetime.now(timezone.utc) - timedelta(hours=24)
    count = await db.research_history.count_documents(
        {"user_id": user_id, "created_at": {"$gte": since}, "is_cached_hit": False}
    )
    if count >= settings.DAILY_USER_LOOKUP_LIMIT:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Daily live research quota ({settings.DAILY_USER_LOOKUP_LIMIT}) reached.",
        )


def _doc_to_history_out(doc: dict) -> HistoryRecordOut:
    return HistoryRecordOut(
        id=str(doc["_id"]),
        user_id=doc["user_id"],
        company_name=doc["company_name"],
        domain=doc["domain"],
        channel=doc["channel"],
        batch_id=doc.get("batch_id"),
        is_cached_hit=doc.get("is_cached_hit", False),
        brief=CompanyBrief.model_validate(doc["brief_snapshot"]),
        created_at=doc["created_at"],
    )


async def research_single_company(
    user_id: str,
    raw_company: str,
    country: str = "",
    channel: ChannelType = "web",
    force_refresh: bool = False,
    batch_id: str | None = None,
) -> HistoryRecordOut:
    company = sanitize_company_input(raw_company)
    base_key = normalize_domain_key(company)
    country_slug = normalize_domain_key(country) if country.strip() else ""
    domain_key = f"{base_key}__{country_slug}" if country_slug else base_key
    db = get_db()
    settings = get_settings()
    now = datetime.now(timezone.utc)

    brief: CompanyBrief | None = None
    is_cached_hit = False

    if not force_refresh:
        cached = await db.company_cache.find_one(
            {"domain": domain_key, "expires_at": {"$gt": now}}
        )
        if cached:
            brief = CompanyBrief.model_validate(cached["brief_data"])
            is_cached_hit = True

    if brief is None:
        await _enforce_daily_quota(user_id)
        brief, _ = await run_company_research(
            company, country=country, user_id=user_id, channel=channel
        )
        if (
            brief.classification.category != "Not found"
            or brief.summary.value != "Not found"
        ):
            expires_at = now + timedelta(hours=settings.CACHE_TTL_HOURS)
            await db.company_cache.update_one(
                {"domain": domain_key},
                {
                    "$set": {
                        "domain": domain_key,
                        "company_name": brief.company_name,
                        "brief_data": brief.model_dump(mode="json"),
                        "updated_at": now,
                        "expires_at": expires_at,
                    }
                },
                upsert=True,
            )

    record_doc = {
        "user_id": user_id,
        "company_name": brief.company_name,
        "domain": domain_key,
        "channel": channel,
        "batch_id": batch_id,
        "is_cached_hit": is_cached_hit,
        "brief_snapshot": brief.model_dump(mode="json"),
        "created_at": now,
    }
    res = await db.research_history.insert_one(record_doc)
    record_doc["_id"] = res.inserted_id
    return _doc_to_history_out(record_doc)


async def research_single_company_stream(
    user_id: str,
    raw_company: str,
    country: str = "",
    channel: ChannelType = "web",
    force_refresh: bool = False,
):
    """Yields real-time progress dicts for SSE streaming of a single company lookup."""
    yield {
        "step": "input_guard",
        "status": "running",
        "message": "Validating input & checking prompt-injection guardrails...",
    }
    company = sanitize_company_input(raw_company)
    base_key = normalize_domain_key(company)
    country_slug = normalize_domain_key(country) if country.strip() else ""
    domain_key = f"{base_key}__{country_slug}" if country_slug else base_key
    yield {
        "step": "input_guard",
        "status": "done",
        "message": f"Input validated ({company}).",
    }

    db = get_db()
    settings = get_settings()
    now = datetime.now(timezone.utc)
    brief: CompanyBrief | None = None
    is_cached_hit = False

    yield {
        "step": "cache",
        "status": "running",
        "message": "Checking 48h MongoDB cache...",
    }
    if not force_refresh:
        cached = await db.company_cache.find_one(
            {"domain": domain_key, "expires_at": {"$gt": now}}
        )
        if cached:
            brief = CompanyBrief.model_validate(cached["brief_data"])
            is_cached_hit = True

    if brief is not None:
        yield {
            "step": "cache",
            "status": "done",
            "message": "Cache hit! Reusing brief from last 48h (0 LLM calls).",
        }
    else:
        yield {
            "step": "cache",
            "status": "done",
            "message": "Cache miss — starting live web research.",
        }
        await _enforce_daily_quota(user_id)
        async for evt in stream_company_research(
            company, country=country, user_id=user_id, channel=channel
        ):
            if evt.get("step") == "_result":
                brief = evt["brief"]
            else:
                yield evt

        if brief is None:
            raise RuntimeError(f"Failed to generate brief for {company}")

        if (
            brief.classification.category != "Not found"
            or brief.summary.value != "Not found"
        ):
            expires_at = now + timedelta(hours=settings.CACHE_TTL_HOURS)
            await db.company_cache.update_one(
                {"domain": domain_key},
                {
                    "$set": {
                        "domain": domain_key,
                        "company_name": brief.company_name,
                        "brief_data": brief.model_dump(mode="json"),
                        "updated_at": now,
                        "expires_at": expires_at,
                    }
                },
                upsert=True,
            )

    yield {
        "step": "save",
        "status": "running",
        "message": "Saving qualification brief to your MongoDB history...",
    }
    record_doc = {
        "user_id": user_id,
        "company_name": brief.company_name,
        "domain": domain_key,
        "channel": channel,
        "batch_id": None,
        "is_cached_hit": is_cached_hit,
        "brief_snapshot": brief.model_dump(mode="json"),
        "created_at": now,
    }
    res = await db.research_history.insert_one(record_doc)
    record_doc["_id"] = res.inserted_id
    record_out = _doc_to_history_out(record_doc)

    yield {
        "step": "save",
        "status": "done",
        "message": "Saved to history.",
    }
    yield {
        "step": "complete",
        "status": "done",
        "message": "Qualification brief ready.",
        "record": record_out.model_dump(mode="json"),
    }


async def research_batch_companies(
    user_id: str,
    companies: list[str],
    channel: ChannelType = "web",
) -> list[HistoryRecordOut]:
    batch_id = str(uuid4())
    semaphore = asyncio.Semaphore(2)

    async def _worker(comp: str) -> HistoryRecordOut:
        async with semaphore:
            return await research_single_company(
                user_id=user_id,
                raw_company=comp,
                channel=channel,
                batch_id=batch_id,
            )

    return await asyncio.gather(*[_worker(c) for c in companies])


async def get_history_record(user_id: str, history_id: str) -> HistoryRecordOut:
    if not ObjectId.is_valid(history_id):
        raise HTTPException(status_code=404, detail="History record not found")
    db = get_db()
    doc = await db.research_history.find_one(
        {"_id": ObjectId(history_id), "user_id": user_id}
    )
    if not doc:
        raise HTTPException(status_code=404, detail="History record not found")
    return _doc_to_history_out(doc)
