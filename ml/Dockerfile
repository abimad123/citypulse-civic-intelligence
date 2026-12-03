FROM python:3.11-slim
WORKDIR /app
COPY ml/requirements.txt ./ml/requirements.txt
RUN python -m pip install --no-cache-dir -r ml/requirements.txt
COPY ml ./ml
ENV CITYPULSE_ML_HOST=0.0.0.0
ENV CITYPULSE_ML_PORT=8001
EXPOSE 8001
CMD ["python", "-m", "ml.service"]
