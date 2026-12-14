import httpx
from bson import ObjectId
from fastapi import APIRouter, HTTPException, Request

from app.core.config import get_settings
from app.db.mongodb import get_db
from app.guardrails.validators import parse_batch_csv
from app.services.export_service import brief_to_chat_summary, brief_to_pdf_bytes
from app.services.research_service import (
    research_batch_companies,
    research_single_company,
)

router = APIRouter(prefix="/telegram", tags=["telegram"])


async def _tg_send_message(chat_id: int | str, text: str) -> None:
    settings = get_settings()
    if not settings.TELEGRAM_BOT_TOKEN:
        return
    url = f"https://api.telegram.org/bot{settings.TELEGRAM_BOT_TOKEN}/sendMessage"
    async with httpx.AsyncClient(timeout=10.0) as client:
        await client.post(
            url,
            json={"chat_id": chat_id, "text": text[:4096], "parse_mode": "Markdown"},
        )


async def _tg_send_pdf(chat_id: int | str, filename: str, pdf_bytes: bytes) -> None:
    settings = get_settings()
    if not settings.TELEGRAM_BOT_TOKEN:
        return
    url = f"https://api.telegram.org/bot{settings.TELEGRAM_BOT_TOKEN}/sendDocument"
    async with httpx.AsyncClient(timeout=20.0) as client:
        await client.post(
            url,
            data={"chat_id": str(chat_id)},
            files={"document": (filename, pdf_bytes, "application/pdf")},
        )


async def _tg_download_file(file_id: str) -> bytes:
    settings = get_settings()
    async with httpx.AsyncClient(timeout=15.0) as client:
        info = await client.get(
            f"https://api.telegram.org/bot{settings.TELEGRAM_BOT_TOKEN}/getFile",
            params={"file_id": file_id},
        )
        file_path = info.json()["result"]["file_path"]
        file_resp = await client.get(
            f"https://api.telegram.org/file/bot{settings.TELEGRAM_BOT_TOKEN}/{file_path}"
        )
        return file_resp.content


@router.post("/webhook")
async def telegram_webhook(request: Request):
    settings = get_settings()
    if settings.TELEGRAM_WEBHOOK_SECRET:
        header_secret = request.headers.get("X-Telegram-Bot-Api-Secret-Token", "")
        if header_secret != settings.TELEGRAM_WEBHOOK_SECRET:
            raise HTTPException(status_code=403, detail="Invalid Telegram secret")

    update = await request.json()
    message = update.get("message") or update.get("edited_message")
    if not message:
        return {"ok": True}

    chat_id = str(message["chat"]["id"])
    text = (message.get("text") or "").strip()
    db = get_db()

    # Handle /link <code> to connect Telegram chat to web user_id
    if text.startswith("/link "):
        code = text.removeprefix("/link ").strip()
        link_doc = await db.bot_link_codes.find_one({"code": code})
        if not link_doc:
            await _tg_send_message(chat_id, "Invalid or expired link code.")
            return {"ok": True}
        await db.users.update_one(
            {"_id": ObjectId(link_doc["user_id"])},
            {"$set": {"telegram_chat_id": chat_id}},
        )
        await db.bot_link_codes.delete_one({"_id": link_doc["_id"]})
        await _tg_send_message(
            chat_id, "Account linked! All lookups here will sync to your web History."
        )
        return {"ok": True}

    if text in ("/start", "/help"):
        await _tg_send_message(
            chat_id,
            "Send `/research <company>` or upload a CSV (max 5 companies). Use `/link <code>` from the web app to sync history.",
        )
        return {"ok": True}

    user_doc = await db.users.find_one({"telegram_chat_id": chat_id})
    user_id = str(user_doc["_id"]) if user_doc else f"tg_{chat_id}"

    # Handle CSV document upload
    document = message.get("document")
    if document and (document.get("file_name", "").lower().endswith(".csv")):
        try:
            raw_bytes = await _tg_download_file(document["file_id"])
            companies = parse_batch_csv(raw_bytes, max_rows=settings.MAX_BATCH_SIZE)
            await _tg_send_message(
                chat_id, f"Researching {len(companies)} companies..."
            )
            records = await research_batch_companies(
                user_id=user_id, companies=companies, channel="telegram"
            )
            for rec in records:
                await _tg_send_message(chat_id, brief_to_chat_summary(rec.brief))
                await _tg_send_pdf(
                    chat_id,
                    f"{rec.domain or 'brief'}.pdf",
                    brief_to_pdf_bytes(rec.brief),
                )
        except Exception as exc:
            await _tg_send_message(chat_id, f"Batch error: {exc}")
        return {"ok": True}

    # Handle /research <company> or plain company name
    query = text.removeprefix("/research").strip() if text.startswith("/research") else text
    if len(query) >= 2:
        await _tg_send_message(chat_id, f"Researching *{query}*...")
        try:
            rec = await research_single_company(
                user_id=user_id, raw_company=query, channel="telegram"
            )
            await _tg_send_message(chat_id, brief_to_chat_summary(rec.brief))
            await _tg_send_pdf(
                chat_id,
                f"{rec.domain or 'brief'}.pdf",
                brief_to_pdf_bytes(rec.brief),
            )
        except Exception as exc:
            await _tg_send_message(chat_id, f"Research failed: {exc}")

    return {"ok": True}
