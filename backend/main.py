from io import BytesIO
import os

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from PIL import Image, ImageOps, UnidentifiedImageError
from pydantic import BaseModel
from starlette.concurrency import run_in_threadpool

from inference import metadata, predict_image

app = FastAPI(title="FruitTester API", description="CNN-based fruit freshness classification", version="2.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[origin.strip() for origin in os.getenv(
        "ALLOWED_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173"
    ).split(",") if origin.strip()],
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)
MAX_IMAGE_SIZE = 5 * 1024 * 1024
MAX_WIDTH = 6000
MAX_HEIGHT = 6000
MAX_PIXELS = 20_000_000


class AnalysisResult(BaseModel):
    fruit: str
    quality: str
    confidence: float


@app.get("/")
def root():
    return {
        "service": "FruitTester API",
        "version": app.version,
        "model_ready": True,
        "model": metadata["model_name"],
        "classes": metadata["classes"],
    }


def analyze_bytes(data: bytes):
    try:
        with Image.open(BytesIO(data), formats=["JPEG", "PNG", "WEBP"]) as image:
            if (image.width > MAX_WIDTH or image.height > MAX_HEIGHT
                    or image.width * image.height > MAX_PIXELS):
                raise HTTPException(400, "Image dimensions too large")
            image.load()
            with ImageOps.exif_transpose(image) as oriented:
                return predict_image(oriented)
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError) as exc:
        raise HTTPException(400, "Invalid image") from exc


@app.post("/api/analyze", response_model=AnalysisResult)
async def analyze_image(image: UploadFile = File(...)):
    try:
        if image.content_type not in {"image/jpeg", "image/png", "image/webp"}:
            raise HTTPException(415, "Unsupported image type")
        data = await image.read(MAX_IMAGE_SIZE + 1)
        if len(data) > MAX_IMAGE_SIZE:
            raise HTTPException(413, "Image exceeds 5 MiB")
        if not data:
            raise HTTPException(400, "Empty image")
        return await run_in_threadpool(analyze_bytes, data)
    finally:
        await image.close()
