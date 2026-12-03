# AI integration guide (for the AI/ML teammate)

The backend runs without any model. It calls an external inference service through a replaceable adapter (`src/integrations/ai`). **No model, weights or metrics are included or claimed.**

## Modes (`AI_PROVIDER`)

| Mode                 | Behaviour                                                                                                                             | Complaint stage                                   | Stored as                                                            |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- | -------------------------------------------------------------------- |
| `disabled` (default) | No call; manual review                                                                                                                | `SUBMITTED`                                       | `status=SKIPPED_DISABLED`, no prediction                             |
| `fixture`            | Deterministic keyword matcher for UI development (`fixture.provider.ts`). **Not a model.** Returns a category only, **no confidence** | `SUBMITTED`                                       | `status=FIXTURE`, `isFixture=true`, model name `dev-keyword-fixture` |
| `http`               | Calls your service                                                                                                                    | `AI_ANALYZED` on valid response, else `SUBMITTED` | `SUCCEEDED` or `FAILED`                                              |

Configuration: `AI_SERVICE_URL`, `AI_SERVICE_API_KEY` (sent as `Authorization: Bearer`), `AI_REQUEST_TIMEOUT_MS` (default 15000), `AI_MAX_RETRIES` (default 1), `AI_LOW_CONFIDENCE_THRESHOLD` (default 0.6).

## Request

`POST {AI_SERVICE_URL}/v1/classify`

```json
{
  "complaintReference": "8a1f…-uuid",
  "description": "Deep pothole near the market crossing",
  "language": "en",
  "image": { "mimeType": "image/jpeg", "base64": "/9j/4AAQ…" }
}
```

- `language` and `image` are optional. `image` is the **first report photo after EXIF/GPS stripping**, base64-encoded. Only one image is sent.
- No reporter identity, contact or precise address is sent.

## Response (validated strictly; anything else is treated as a failure)

```json
{
  "modelName": "citypulse-multimodal",
  "modelVersion": "0.1.0",
  "predictedCategory": "POTHOLE",
  "confidence": 0.82,
  "textPrediction": { "category": "POTHOLE", "confidence": 0.79 },
  "imagePrediction": { "category": "POTHOLE", "confidence": 0.86 },
  "fusionScore": 0.83,
  "reviewRecommended": false,
  "processedAt": "2026-12-01T10:15:00Z"
}
```

- Categories: `POTHOLE | GARBAGE_ACCUMULATION | DAMAGED_STREETLIGHT | WATER_LEAKAGE | DRAINAGE_PROBLEM | UNKNOWN`.
- All confidences must be in [0, 1]. `textPrediction`, `imagePrediction`, `fusionScore`, `reviewRecommended`, `processedAt` are optional/nullable.
- Please return calibrated probabilities if available and document what `confidence` means.

## Backend handling

- **Timeout** per attempt (`AbortSignal.timeout`).
- **Retries** only for network errors and HTTP 429/502/503/504, with exponential backoff (250 ms, 500 ms…). 4xx and malformed bodies are not retried.
- **Review flags**: `LOW_CONFIDENCE` (< threshold), `CONFLICTING_TEXT_IMAGE_PREDICTIONS`, `MODEL_PREDICTED_UNKNOWN`, `MODEL_REQUESTED_REVIEW`. Low confidence **never lowers priority**.
- **Persistence**: every attempt is a row in `AiTriageResult` with model name/version, predictions, raw response, `durationMs`, error message. Human decisions are stored separately, so predictions can later be compared against reviewed outcomes.
- **Failure**: complaint is still created, stage stays `SUBMITTED`, reason `AI_UNAVAILABLE_MANUAL_REVIEW`.
- Inference runs before the DB transaction, synchronously in the request. If your service is slow, lower `AI_REQUEST_TIMEOUT_MS`; an async job queue is a documented future option.

## Testing your service against the backend

1. Start your FastAPI service on a free port (for example `http://localhost:8001` when Express runs on `8000`, or `http://localhost:8000` when Express runs on `4000`) exposing `POST /v1/classify`.
2. In `.env`: `AI_PROVIDER=http`, `AI_SERVICE_URL=http://localhost:8001` (and `AI_SERVICE_API_KEY` if your FastAPI service checks Bearer auth).
3. Submit a complaint; inspect `triage` in the response and `GET /authority/dashboard → aiInference`.
4. Automated contract tests: `tests/unit/ai-adapter.test.ts` and `tests/integration/ai-http.test.ts` (stubbed service).

## Minimal reference stub (for contract testing only — returns no real prediction logic)

```python
# contract_stub.py — returns UNKNOWN with low confidence so every complaint goes to review
from fastapi import FastAPI
from pydantic import BaseModel
from datetime import datetime, timezone

app = FastAPI()

class Req(BaseModel):
    complaintReference: str
    description: str
    language: str | None = None
    image: dict | None = None

@app.post("/v1/classify")
def classify(req: Req):
    return {"modelName": "contract-stub", "modelVersion": "0.0.0", "predictedCategory": "UNKNOWN",
            "confidence": 0.0, "reviewRecommended": True,
            "processedAt": datetime.now(timezone.utc).isoformat()}
```

## Future

- Repair-verification (before/after comparison) through the same adapter pattern — not implemented; no similarity scores are produced.
- Async inference (job table + worker) if latency becomes a problem.
