"""Small local HTTP bridge for the bundled CityPulse photo classifier."""

import base64
import binascii
import json
import os
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from io import BytesIO
from pathlib import Path

from PIL import Image

from ml.vision.classifier import DEFAULT_CHECKPOINT, PhotoClassifier

MAP = {
    "pothole": "POTHOLE",
    "garbage": "GARBAGE_ACCUMULATION",
    "streetlight": "DAMAGED_STREETLIGHT",
    "water leakage": "WATER_LEAKAGE",
    "drainage": "DRAINAGE_PROBLEM",
}
model = None


class Handler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        return

    def send_json(self, status, body):
        data = json.dumps(body).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        global model
        if self.path != "/health":
            self.send_json(404, {"error": "not_found"})
            return
        try:
            if model is None:
                model = PhotoClassifier(Path(os.environ.get("CITYPULSE_MODEL_PATH", DEFAULT_CHECKPOINT)))
            self.send_json(200, {"status": "ready", "model": "citypulse-vision"})
        except Exception:
            self.send_json(503, {"status": "unavailable"})

    def do_POST(self):
        global model
        if self.path != "/v1/classify":
            self.send_json(404, {"error": "not_found"})
            return
        key = os.environ.get("AI_SERVICE_API_KEY", "")
        if key and self.headers.get("Authorization") != f"Bearer {key}":
            self.send_json(401, {"error": "unauthorized"})
            return
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if size < 1 or size > 12 * 1024 * 1024:
                raise ValueError("invalid request size")
            body = json.loads(self.rfile.read(size))
            encoded = body.get("image", {}).get("base64")
            if not encoded:
                self.send_json(422, {"error": "image_required"})
                return
            raw = base64.b64decode(encoded, validate=True)
            if model is None:
                model = PhotoClassifier(Path(os.environ.get("CITYPULSE_MODEL_PATH", DEFAULT_CHECKPOINT)))
            with Image.open(BytesIO(raw)) as img:
                label, score = model.predict(img)
            cat = MAP.get(label.strip().lower(), "UNKNOWN")
            if cat == "UNKNOWN":
                self.send_json(422, {"error": "unsupported_model_label"})
                return
            pred = {"category": cat, "confidence": max(0.0, min(1.0, float(score)))}
            self.send_json(200, {
                "modelName": "citypulse-vision",
                "modelVersion": "bundled-checkpoint-v1",
                "predictedCategory": cat,
                "confidence": pred["confidence"],
                "imagePrediction": pred,
                "reviewRecommended": True,
                "processedAt": datetime.now(timezone.utc).isoformat(),
            })
        except (ValueError, TypeError, KeyError, binascii.Error, json.JSONDecodeError):
            self.send_json(400, {"error": "invalid_request"})
        except Exception:
            self.send_json(503, {"error": "model_unavailable"})


if __name__ == "__main__":
    host = os.environ.get("CITYPULSE_ML_HOST", "127.0.0.1")
    port = int(os.environ.get("CITYPULSE_ML_PORT", "8001"))
    ThreadingHTTPServer((host, port), Handler).serve_forever()
