import json

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from fastapi.responses import StreamingResponse

from app.core.config import get_settings
from app.core.security import get_current_user_id
from app.db.models import HistoryRecordOut, ResearchRequest
from app.guardrails.validators import parse_batch_csv
from app.services.research_service import (
    research_batch_companies,
    research_single_company,
    research_single_company_stream,
)

router = APIRouter(prefix="/research", tags=["research"])


@router.post("", response_model=HistoryRecordOut)
async def research_one(
    payload: ResearchRequest,
    user_id: str = Depends(get_current_user_id),
):
    return await research_single_company(
        user_id=user_id,
        raw_company=payload.company,
        country=payload.country,
        channel="web",
        force_refresh=payload.force_refresh,
    )


@router.post("/stream")
async def research_one_stream(
    payload: ResearchRequest,
    user_id: str = Depends(get_current_user_id),
):
    async def event_generator():
        try:
            async for evt in research_single_company_stream(
                user_id=user_id,
                raw_company=payload.company,
                country=payload.country,
                channel="web",
                force_refresh=payload.force_refresh,
            ):
                yield f"data: {json.dumps(evt)}\n\n"
        except HTTPException as exc:
            err = {"step": "error", "status": "error", "message": exc.detail}
            yield f"data: {json.dumps(err)}\n\n"
        except Exception as exc:
            err = {"step": "error", "status": "error", "message": str(exc)}
            yield f"data: {json.dumps(err)}\n\n"

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@router.post("/batch", response_model=list[HistoryRecordOut])
async def research_batch(
    file: UploadFile = File(...),
    user_id: str = Depends(get_current_user_id),
):
    settings = get_settings()
    raw_bytes = await file.read()
    companies = parse_batch_csv(raw_bytes, max_rows=settings.MAX_BATCH_SIZE)
    return await research_batch_companies(
        user_id=user_id,
        companies=companies,
        channel="web",
    )
