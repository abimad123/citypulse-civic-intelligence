"""CityPulse ONNX image classification API."""

import base64
import binascii
import hmac
import json
import os
from datetime import datetime, timezone
from io import BytesIO
from pathlib import Path

import numpy as np
import onnxruntime as ort
from fastapi import FastAPI, Header, HTTPException, Request
from PIL import Image, ImageOps
from pydantic import BaseModel
import uvicorn

MAP = {
    "pothole": "POTHOLE",
    "garbage": "GARBAGE_ACCUMULATION",
    "streetlight": "DAMAGED_STREETLIGHT",
    "water leakage": "WATER_LEAKAGE",
    "drainage": "DRAINAGE_PROBLEM",
}
ASSET_DIR = Path(__file__).resolve().parent / "weights"
PATH = Path(os.environ.get("CITYPULSE_MODEL_PATH", ASSET_DIR / "model.onnx"))
LABEL_PATH = Path(os.environ.get("CITYPULSE_LABELS_PATH", ASSET_DIR / "labels.json"))
SIZE = 0
MEAN = np.asarray([0.485, 0.456, 0.406], dtype=np.float32).reshape(1, 3, 1, 1)
STD = np.asarray([0.229, 0.224, 0.225], dtype=np.float32).reshape(1, 3, 1, 1)
app = FastAPI(title="CityPulse Vision", docs_url=None, redoc_url=None)
session = None
labels = ()


class ImageData(BaseModel):
    base64: str


class ClassifyData(BaseModel):
    image: ImageData


def load_model():
    global session, labels, SIZE
    if session is None:
        if not PATH.is_file() or not LABEL_PATH.is_file():
            raise RuntimeError("ONNX model assets are unavailable")
        labels = tuple(json.loads(LABEL_PATH.read_text(encoding="utf-8")))
        opts = ort.SessionOptions()
        opts.intra_op_num_threads = 1
        opts.inter_op_num_threads = 1
        opts.execution_mode = ort.ExecutionMode.ORT_SEQUENTIAL
        opts.graph_optimization_level = ort.GraphOptimizationLevel.ORT_DISABLE_ALL
        opts.enable_mem_pattern = False
        opts.enable_cpu_mem_arena = False
        session = ort.InferenceSession(
            str(PATH), sess_options=opts, providers=["CPUExecutionProvider"]
        )
        SIZE = int(session.get_inputs()[0].shape[2])
    return session


def prep(img):
    img = ImageOps.exif_transpose(img).convert("RGB")
    img = ImageOps.fit(img, (SIZE, SIZE), method=Image.Resampling.BICUBIC, centering=(0.5, 0.5))
    arr = np.asarray(img, dtype=np.float32) / 255.0
    arr = np.transpose(arr, (2, 0, 1))[None, ...]
    return (arr - MEAN) / STD


def pred(img):
    run = load_model()
    logits = run.run(None, {run.get_inputs()[0].name: prep(img)})[0][0]
    scores = np.exp(logits - np.max(logits))
    scores /= scores.sum()
    idx = int(np.argmax(scores))
    return labels[idx], float(scores[idx])


@app.get("/health")
def health():
    try:
        load_model()
    except Exception as err:
        raise HTTPException(status_code=503, detail="model_unavailable") from err
    return {"status": "ready", "model": "citypulse-vision", "provider": "CPUExecutionProvider"}


@app.post("/v1/classify")
async def classify(data: ClassifyData, request: Request, x_api_key: str | None = Header(default=None)):
    key = os.environ.get("AI_SERVICE_API_KEY", "")
    auth = request.headers.get("authorization", "")
    bearer = auth[7:] if auth.lower().startswith("bearer ") else ""
    if key and not (hmac.compare_digest(x_api_key or "", key) or hmac.compare_digest(bearer, key)):
        raise HTTPException(status_code=401, detail="unauthorized")
    try:
        raw = base64.b64decode(data.image.base64, validate=True)
        if not raw or len(raw) > 12 * 1024 * 1024:
            raise ValueError("invalid image size")
        with Image.open(BytesIO(raw)) as img:
            label, score = pred(img)
        cat = MAP.get(label.strip().lower(), "UNKNOWN")
        if cat == "UNKNOWN":
            raise HTTPException(status_code=422, detail="unsupported_model_label")
        score = max(0.0, min(1.0, score))
        now = datetime.now(timezone.utc).isoformat()
        return {
            "modelName": "citypulse-vision",
            "modelVersion": "onnx-efficientnetv2s-v1",
            "predictedCategory": cat,
            "confidence": score,
            "imagePrediction": {"category": cat, "confidence": score},
            "reviewRecommended": True,
            "processedAt": now,
        }
    except HTTPException:
        raise
    except (ValueError, TypeError, binascii.Error) as err:
        raise HTTPException(status_code=400, detail="invalid_request") from err
    except Exception as err:
        raise HTTPException(status_code=503, detail="model_unavailable") from err


if __name__ == "__main__":
    host = os.environ.get("CITYPULSE_ML_HOST", "0.0.0.0")
    port = int(os.environ.get("PORT", os.environ.get("CITYPULSE_ML_PORT", "8000")))
    uvicorn.run(app, host=host, port=port, workers=1)
