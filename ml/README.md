# CityPulse image classification

EfficientNetV2-S suggests one of five civic categories for a complaint photo. The source checkpoint is `ml/weights/citypulse-vision.pt`; the HTTP runtime uses an exported ONNX model.

## Export and verification

Install the export dependencies and convert the checkpoint once:

```sh
python -m pip install -r ml/requirements-export.txt
python -m ml.export_onnx
```

The exporter writes `ml/weights/model.onnx` and `ml/weights/labels.json`, then compares eight deterministic sample predictions with PyTorch. It stops if any predicted class differs. The Docker build performs this export in a separate build stage, so the final image has no PyTorch or Torchvision installation.

## Local API

Install the runtime dependencies and start the API from the repository root:

```sh
python -m pip install -r ml/requirements.txt
python -m ml.service
```

The API reads `PORT` first, then `CITYPULSE_ML_PORT` (default `8000`), listens on `0.0.0.0`, exposes `GET /health`, and implements `POST /v1/classify`. Set `AI_SERVICE_API_KEY` to require a key. Requests may use `X-API-Key`; the backend's existing `Authorization: Bearer` header is accepted too. Configure matching `AI_SERVICE_API_KEY` values for the backend and ML service.

For local backend integration, set `AI_PROVIDER=http`, `AI_SERVICE_URL=http://127.0.0.1:8001`, and the shared key in `backend/.env`. The API returns image classification and always recommends human review. It does not infer report text or produce repair similarity scores. Confidence is the model softmax score and has not been calibrated.

## Docker

Build from the repository root with `docker build -f ml/Dockerfile -t citypulse-ml .`. The multi-stage build exports the checkpoint in a Torch-enabled stage and installs only FastAPI, Uvicorn, ONNX Runtime, NumPy, and Pillow into the final image. When run in the existing Compose stack, the backend reaches it at `http://ml:8001`.

## Training

Training remains in `ml/vision/train.py` and requires a CUDA-enabled PyTorch/Torchvision environment and the source photo archives listed in `ml/vision/dataset.py`. The runtime dependencies are intentionally separate from the heavier export/training dependencies.
