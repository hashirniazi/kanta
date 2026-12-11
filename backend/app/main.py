from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from app.config import AWS_REGION, DDB_PREFIX, FRONTEND_DIST, S3_BUCKET, SNS_TOPIC_ARN
from app.logger import log_startup
from app.routers import kantas, parties, weigh


@asynccontextmanager
async def lifespan(_app: FastAPI):
    log_startup(AWS_REGION, S3_BUCKET, DDB_PREFIX, SNS_TOPIC_ARN)
    yield


app = FastAPI(title="Kanta Weighbridge API", version="1.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(kantas.router)
app.include_router(parties.router)
app.include_router(weigh.router)

if FRONTEND_DIST.is_dir():
    assets_dir = FRONTEND_DIST / "assets"
    if assets_dir.is_dir():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

    @app.get("/{full_path:path}")
    def spa_fallback(full_path: str):
        if full_path.startswith("api/"):
            return JSONResponse({"detail": "Not found"}, status_code=404)
        candidate = FRONTEND_DIST / full_path
        if full_path and candidate.is_file():
            return FileResponse(candidate)
        return FileResponse(FRONTEND_DIST / "index.html")
