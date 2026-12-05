from contextlib import asynccontextmanager
import threading

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from app.config import get_settings
from app.database import Base, SessionLocal, engine
from app.routers import admin, ai, auth, bookings, experiments, facilities, operator
from app.seed import seed_database
from app.services.ai_engine import get_ai_engine_status

settings = get_settings()

_init_lock = threading.Lock()
_db_initialized = False


def ensure_database_initialized() -> None:
    global _db_initialized
    if _db_initialized:
        return
    with _init_lock:
        if _db_initialized:
            return
        Base.metadata.create_all(bind=engine)
        db = SessionLocal()
        try:
            seed_database(db)
        finally:
            db.close()
        _db_initialized = True


@asynccontextmanager
async def lifespan(_: FastAPI):
    ensure_database_initialized()
    yield


app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    description="ParkIQ — AI-Powered Smart Parking Discovery, Booking & Demand Intelligence Platform",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list + ["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def ensure_seeded_middleware(request: Request, call_next):
    if not _db_initialized and request.url.path != "/api/health":
        ensure_database_initialized()
    return await call_next(request)


app.include_router(auth.router)
app.include_router(facilities.router)
app.include_router(bookings.router)
app.include_router(ai.router)
app.include_router(operator.router)
app.include_router(admin.router)
app.include_router(experiments.router)


@app.get("/api/health")
def health_check():
    db_ok = False
    pg_version = "unknown"
    try:
        ensure_database_initialized()
        with engine.connect() as conn:
            pg_version = str(conn.execute(text("SELECT version()")).scalar_one())
            db_ok = True
    except Exception as exc:
        pg_version = f"error: {exc}"

    return {
        "status": "ok" if db_ok else "degraded",
        "service": settings.app_name,
        "version": settings.app_version,
        "database": {
            "connected": db_ok,
            "engine": "PostgreSQL",
            "version": pg_version.split(",")[0],
        },
        "ai_engine": get_ai_engine_status(),
    }
