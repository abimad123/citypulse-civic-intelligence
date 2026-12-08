FROM python:3.11-slim AS export
WORKDIR /app
COPY ml/requirements-export.txt ./ml/requirements-export.txt
COPY ml/requirements.txt ./ml/requirements.txt
RUN python -m pip install --no-cache-dir -r ml/requirements-export.txt
COPY ml/__init__.py ./ml/__init__.py
COPY ml/export_onnx.py ./ml/export_onnx.py
COPY ml/vision ./ml/vision
COPY ml/weights/citypulse-vision.pt ./ml/weights/citypulse-vision.pt
RUN python -m ml.export_onnx

FROM python:3.11-slim AS runtime
WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1
ENV PYTHONUNBUFFERED=1
ENV MALLOC_ARENA_MAX=1
ENV OMP_NUM_THREADS=1
ENV CITYPULSE_ML_HOST=0.0.0.0
ENV CITYPULSE_ML_PORT=8001
COPY ml/requirements.txt ./ml/requirements.txt
RUN python -m pip install --no-cache-dir -r ml/requirements.txt
COPY ml/__init__.py ./ml/__init__.py
COPY ml/service.py ./ml/service.py
COPY --from=export /app/ml/weights/model.onnx ./ml/weights/model.onnx
COPY --from=export /app/ml/weights/labels.json ./ml/weights/labels.json
EXPOSE 8001
CMD ["python", "-m", "ml.service"]
