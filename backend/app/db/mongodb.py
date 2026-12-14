from urllib.parse import quote_plus

import certifi
from motor.motor_asyncio import AsyncIOMotorClient, AsyncIOMotorDatabase
from pymongo import ASCENDING, DESCENDING

from app.core.config import get_settings


def _normalize_mongo_uri(uri: str) -> str:
    """Escape unencoded username/password characters in MongoDB URIs per RFC 3986."""
    if "://" not in uri or "@" not in uri:
        return uri
    scheme, rest = uri.split("://", 1)
    # Use rsplit so any '@' inside the password stays in the credentials section
    userinfo, host_and_path = rest.rsplit("@", 1)
    if ":" not in userinfo:
        return uri
    user, password = userinfo.split(":", 1)
    # Avoid double-encoding if already percent-encoded
    safe_user = quote_plus(user) if "%" not in user else user
    safe_pass = quote_plus(password) if "%" not in password else password
    return f"{scheme}://{safe_user}:{safe_pass}@{host_and_path}"


class MongoManager:
    """Manages async MongoDB client lifecycle and collection indexes."""

    client: AsyncIOMotorClient | None = None
    db: AsyncIOMotorDatabase | None = None

    async def connect(self) -> None:
        settings = get_settings()
        uri = _normalize_mongo_uri(settings.MONGODB_URI.strip())
        client_kwargs = {"serverSelectionTimeoutMS": 8000}
        if uri.startswith("mongodb+srv://") or "tls=true" in uri.lower():
            client_kwargs["tlsCAFile"] = certifi.where()
        self.client = AsyncIOMotorClient(uri, **client_kwargs)
        self.db = self.client[settings.MONGODB_DB_NAME]
        await self._ensure_indexes()

    async def disconnect(self) -> None:
        if self.client is not None:
            self.client.close()
            self.client = None
            self.db = None

    async def _ensure_indexes(self) -> None:
        if self.db is None:
            return
        # Users
        await self.db.users.create_index([("email", ASCENDING)], unique=True)
        await self.db.users.create_index([("telegram_chat_id", ASCENDING)], sparse=True)

        # Global company cache with automatic TTL expiry
        await self.db.company_cache.create_index([("domain", ASCENDING)], unique=True)
        await self.db.company_cache.create_index(
            [("expires_at", ASCENDING)], expireAfterSeconds=0
        )

        # User-scoped research history
        await self.db.research_history.create_index(
            [("user_id", ASCENDING), ("created_at", DESCENDING)]
        )
        await self.db.research_history.create_index([("batch_id", ASCENDING)], sparse=True)

        # Short-lived bot linking codes
        await self.db.bot_link_codes.create_index([("code", ASCENDING)], unique=True)
        await self.db.bot_link_codes.create_index(
            [("expires_at", ASCENDING)], expireAfterSeconds=0
        )


mongo = MongoManager()


def get_db() -> AsyncIOMotorDatabase:
    if mongo.db is None:
        raise RuntimeError("MongoDB is not initialized")
    return mongo.db
