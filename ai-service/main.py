import os
from typing import List
from fastapi import FastAPI, File, UploadFile, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from services.plate_recognizer import recognize_plate_from_bytes, CV2_AVAILABLE, TESSERACT_AVAILABLE

app = FastAPI(
    title="ParkSmart AI Vision & Analytics Microservice",
    version="1.0.0",
    description="OpenCV + OCR ANPR and parking demand analysis microservice"
)

allowed = os.getenv("ALLOWED_ORIGINS", "http://localhost:5000,http://localhost:5173").split(",")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in allowed],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"]
)


class DemandInput(BaseModel):
    hourly_counts: List[int]


@app.get("/health")
def health():
    return {
        "status": "ok",
        "service": "parksmart-ai-service",
        "opencv_available": CV2_AVAILABLE,
        "tesseract_available": TESSERACT_AVAILABLE
    }


@app.post("/api/anpr/recognize")
async def recognize_anpr(file: UploadFile = File(...)):
    content = await file.read()
    if not content:
        raise HTTPException(status_code=400, detail="Uploaded image is empty")
    if len(content) > 5 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="Image exceeds 5MB limit")
    return recognize_plate_from_bytes(content, filename=file.filename or "")


@app.post("/api/demand/forecast")
def forecast_demand(payload: DemandInput):
    counts = payload.hourly_counts
    total = sum(counts)
    if total < 10:
        return {
            "sufficient_data": False,
            "message": "Insufficient historical records for forecasting (minimum 10 required).",
            "forecast": []
        }
    max_val = max(1, max(counts))
    forecast = [
        {"hour": h, "predicted_occupancy_pct": round((c / max_val) * 90 + 5, 1)}
        for h, c in enumerate(counts)
    ]
    return {"sufficient_data": True, "forecast": forecast}
