from datetime import datetime, timedelta, timezone
import secrets

from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, Request, Response, status

from app.core.config import get_settings
from app.core.security import (
    create_access_token,
    create_refresh_token,
    decode_token,
    get_current_user_id,
    hash_password,
    verify_password,
)
from app.db.models import UserLoginRequest, UserPublic, UserRegisterRequest
from app.db.mongodb import get_db

router = APIRouter(prefix="/auth", tags=["auth"])


def _set_auth_cookies(response: Response, access: str, refresh: str) -> None:
    settings = get_settings()
    samesite = settings.COOKIE_SAMESITE.lower()
    response.set_cookie(
        key="access_token",
        value=access,
        httponly=True,
        secure=settings.COOKIE_SECURE,
        samesite=samesite,
        max_age=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
    )
    response.set_cookie(
        key="refresh_token",
        value=refresh,
        httponly=True,
        secure=settings.COOKIE_SECURE,
        samesite=samesite,
        max_age=settings.REFRESH_TOKEN_EXPIRE_DAYS * 86400,
    )


def _to_user_public(doc: dict) -> UserPublic:
    return UserPublic(
        id=str(doc["_id"]),
        email=doc["email"],
        name=doc["name"],
        telegram_chat_id=doc.get("telegram_chat_id"),
    )


@router.post("/register", response_model=UserPublic, status_code=status.HTTP_201_CREATED)
async def register(payload: UserRegisterRequest, response: Response):
    db = get_db()
    email = payload.email.lower().strip()
    existing = await db.users.find_one({"email": email})
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Email is already registered.",
        )

    user_doc = {
        "email": email,
        "name": payload.name.strip(),
        "password_hash": hash_password(payload.password),
        "telegram_chat_id": None,
        "created_at": datetime.now(timezone.utc),
    }
    res = await db.users.insert_one(user_doc)
    user_doc["_id"] = res.inserted_id
    user_id = str(res.inserted_id)

    _set_auth_cookies(
        response, create_access_token(user_id), create_refresh_token(user_id)
    )
    return _to_user_public(user_doc)


@router.post("/login", response_model=UserPublic)
async def login(payload: UserLoginRequest, response: Response):
    db = get_db()
    email = payload.email.lower().strip()
    user_doc = await db.users.find_one({"email": email})
    if not user_doc or not verify_password(payload.password, user_doc["password_hash"]):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )

    user_id = str(user_doc["_id"])
    _set_auth_cookies(
        response, create_access_token(user_id), create_refresh_token(user_id)
    )
    return _to_user_public(user_doc)


@router.post("/refresh")
async def refresh_tokens(request: Request, response: Response):
    refresh = request.cookies.get("refresh_token")
    if not refresh:
        raise HTTPException(status_code=401, detail="Missing refresh token")
    payload = decode_token(refresh, token_type="refresh")
    user_id = str(payload["sub"])
    _set_auth_cookies(
        response, create_access_token(user_id), create_refresh_token(user_id)
    )
    return {"status": "refreshed"}


@router.post("/logout")
async def logout(response: Response):
    settings = get_settings()
    samesite = settings.COOKIE_SAMESITE.lower()
    response.delete_cookie(
        "access_token",
        secure=settings.COOKIE_SECURE,
        samesite=samesite,
    )
    response.delete_cookie(
        "refresh_token",
        secure=settings.COOKIE_SECURE,
        samesite=samesite,
    )
    return {"status": "logged_out"}


@router.get("/me", response_model=UserPublic)
async def me(user_id: str = Depends(get_current_user_id)):
    db = get_db()
    doc = await db.users.find_one({"_id": ObjectId(user_id)})
    if not doc:
        raise HTTPException(status_code=404, detail="User not found")
    return _to_user_public(doc)


@router.post("/link-bot")
async def generate_bot_link_code(
    user_id: str = Depends(get_current_user_id),
):
    """Generate a 10-minute 6-digit Telegram link code."""
    db = get_db()
    code = f"{secrets.randbelow(900000) + 100000}"
    now = datetime.now(timezone.utc)
    await db.bot_link_codes.insert_one(
        {
            "code": code,
            "user_id": user_id,
            "created_at": now,
            "expires_at": now + timedelta(minutes=10),
        }
    )
    return {"telegram_link_code": code, "expires_in_minutes": 10}
