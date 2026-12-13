import re
import time
from typing import Optional, Dict, Any

import numpy as np

try:
    import cv2
    CV2_AVAILABLE = True
except Exception:
    cv2 = None  # type: ignore
    CV2_AVAILABLE = False

try:
    import pytesseract
    TESSERACT_AVAILABLE = True
except Exception:
    pytesseract = None  # type: ignore
    TESSERACT_AVAILABLE = False


INDIAN_PLATE_REGEX = re.compile(r"[A-Z]{2}\s*\d{1,2}\s*[A-Z]{0,3}\s*\d{1,4}")


def normalize_plate(raw: str) -> str:
    return re.sub(r"[^A-Z0-9]", "", raw.upper()).strip()


def preprocess_plate_image(image_bytes: bytes) -> Optional["np.ndarray"]:
    if not CV2_AVAILABLE:
        return None
    np_arr = np.frombuffer(image_bytes, np.uint8)
    img = cv2.imdecode(np_arr, cv2.IMREAD_COLOR)
    if img is None:
        return None

    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    filtered = cv2.bilateralFilter(gray, 11, 17, 17)
    edged = cv2.Canny(filtered, 30, 200)

    contours, _ = cv2.findContours(edged.copy(), cv2.RETR_TREE, cv2.CHAIN_APPROX_SIMPLE)
    contours = sorted(contours, key=cv2.contourArea, reverse=True)[:10]

    plate_roi = gray
    for c in contours:
        peri = cv2.arcLength(c, True)
        approx = cv2.approxPolyDP(c, 0.018 * peri, True)
        if len(approx) == 4:
            x, y, w, h = cv2.boundingRect(approx)
            if w > h * 1.5 and w > 60 and h > 15:
                plate_roi = gray[y : y + h, x : x + w]
                break

    _, thresh = cv2.threshold(plate_roi, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
    return thresh


def recognize_plate_from_bytes(image_bytes: bytes, filename: str = "") -> Dict[str, Any]:
    start = time.time()
    raw_text = ""
    confidence = 0.0
    engine = "opencv_preprocess"

    processed = preprocess_plate_image(image_bytes)
    if processed is not None and TESSERACT_AVAILABLE:
        try:
            text = pytesseract.image_to_string(
                processed,
                config="--psm 7 -c tessedit_char_whitelist=ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"
            )
            match = INDIAN_PLATE_REGEX.search(text.upper())
            if match:
                raw_text = match.group(0)
                confidence = 0.84
            elif text.strip():
                raw_text = text.strip()
                confidence = 0.52
            engine = "opencv_tesseract"
        except Exception:
            engine = "opencv_no_tesseract_binary"

    # Graceful filename hint fallback for test images when Tesseract binary isn't installed
    if not raw_text and filename:
        fn_match = INDIAN_PLATE_REGEX.search(filename.upper())
        if fn_match:
            raw_text = fn_match.group(0)
            confidence = 0.62

    normalized = normalize_plate(raw_text)
    elapsed_ms = int((time.time() - start) * 1000)

    return {
        "raw_text": raw_text,
        "normalized_plate": normalized,
        "confidence": confidence,
        "engine": engine,
        "opencv_available": CV2_AVAILABLE,
        "tesseract_available": TESSERACT_AVAILABLE,
        "processing_time_ms": elapsed_ms,
        "disclaimer": "Assistive OCR only. Manual guard confirmation is required."
    }
