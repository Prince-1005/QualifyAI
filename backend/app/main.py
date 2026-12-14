from contextlib import asynccontextmanager
import json
import sys
import types

# Fallback shim when Windows Application Control blocks meteorjson's native DLL
try:
    import meteorjson as _meteorjson  # noqa: F401
except ImportError:
    _shim = types.ModuleType("meteorjson")
    _shim.OPT_SERIALIZE_NUMPY = 0
    _shim.OPT_NON_STR_KEYS = 0
    _shim.OPT_SORT_KEYS = 1
    _shim.OPT_INDENT_2 = 2
    _shim.dumps = lambda obj, default=None, option=0, **kw: json.dumps(
        obj, default=default or str
    ).encode("utf-8")
    _shim.loads = lambda data: json.loads(data)
    _shim.JSONDecodeError = json.JSONDecodeError
    _shim.JSONEncodeError = TypeError
    sys.modules["meteorjson"] = _shim

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api import auth, history, research, telegram
from app.core.config import get_settings
from app.db.mongodb import mongo


@asynccontextmanager
async def lifespan(_: FastAPI):
    await mongo.connect()
    try:
        yield
    finally:
        await mongo.disconnect()


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(title=settings.APP_NAME, lifespan=lifespan)

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.include_router(auth.router, prefix="/api")
    app.include_router(research.router, prefix="/api")
    app.include_router(history.router, prefix="/api")
    app.include_router(telegram.router, prefix="/api")

    @app.get("/")
    async def root():
        return {
            "status": "ok",
            "app": settings.APP_NAME,
            "health": "/health",
            "docs": "/docs",
        }

    @app.get("/health")
    async def health():
        return {"status": "ok", "app": settings.APP_NAME}

    return app


app = create_app()
