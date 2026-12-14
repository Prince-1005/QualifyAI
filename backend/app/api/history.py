from typing import Literal

from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, Query, Response

from app.core.security import get_current_user_id
from app.db.models import CompanyBrief, HistoryRecordOut
from app.db.mongodb import get_db
from app.services.export_service import brief_to_csv_bytes, brief_to_pdf_bytes
from app.services.research_service import get_history_record

router = APIRouter(prefix="/history", tags=["history"])


@router.get("", response_model=list[HistoryRecordOut])
async def list_history(
    limit: int = Query(default=30, ge=1, le=100),
    user_id: str = Depends(get_current_user_id),
):
    db = get_db()
    cursor = (
        db.research_history.find({"user_id": user_id})
        .sort("created_at", -1)
        .limit(limit)
    )
    items: list[HistoryRecordOut] = []
    async for doc in cursor:
        items.append(
            HistoryRecordOut(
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
        )
    return items


@router.get("/{history_id}", response_model=HistoryRecordOut)
async def get_one_history(
    history_id: str,
    user_id: str = Depends(get_current_user_id),
):
    return await get_history_record(user_id=user_id, history_id=history_id)


@router.delete("/{history_id}")
async def delete_history(
    history_id: str,
    user_id: str = Depends(get_current_user_id),
):
    if not ObjectId.is_valid(history_id):
        raise HTTPException(status_code=404, detail="Record not found")
    db = get_db()
    res = await db.research_history.delete_one(
        {"_id": ObjectId(history_id), "user_id": user_id}
    )
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Record not found")
    return {"deleted": True}


@router.get("/{history_id}/export")
async def export_history(
    history_id: str,
    format: Literal["json", "csv", "pdf"] = "json",
    user_id: str = Depends(get_current_user_id),
):
    record = await get_history_record(user_id=user_id, history_id=history_id)
    slug = record.domain or "company-brief"

    if format == "json":
        return Response(
            content=record.brief.model_dump_json(indent=2),
            media_type="application/json",
            headers={"Content-Disposition": f'attachment; filename="{slug}.json"'},
        )
    if format == "csv":
        return Response(
            content=brief_to_csv_bytes(record.brief),
            media_type="text/csv",
            headers={"Content-Disposition": f'attachment; filename="{slug}.csv"'},
        )
    return Response(
        content=brief_to_pdf_bytes(record.brief),
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{slug}.pdf"'},
    )
