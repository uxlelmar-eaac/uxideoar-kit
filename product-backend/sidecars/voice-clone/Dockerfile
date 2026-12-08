# syntax=docker/dockerfile:1
# Local voice cloning sidecar: Chatterbox Multilingual (MIT, Resemble AI) +
# FastAPI. CPU by default (TORCH_INDEX=cpu); for NVIDIA build with
# --build-arg TORCH_INDEX=cu124. Weights download once to /models (volume).
FROM python:3.11-slim-bookworm

ARG TORCH_INDEX=cpu
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg libsndfile1 \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY requirements.txt ./
RUN pip install --no-cache-dir torch==2.6.0 torchaudio==2.6.0 --index-url https://download.pytorch.org/whl/${TORCH_INDEX} \
    && pip install --no-cache-dir -r requirements.txt

COPY app ./app
# Debian already ships a system group named `voice` (GID 22); do not let
# useradd try to create a matching group.
RUN useradd --create-home --uid 10001 --gid voice --no-user-group voice \
    && mkdir -p /models && chown -R voice /app /models
USER voice
ENV SIDECAR_REQUIRE_TOKEN=1 PORT=4400 PYTHONUNBUFFERED=1 HF_HOME=/models/hf VOICE_CLONE_PRELOAD=1
EXPOSE 4400
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
  CMD python -c "import json,os,urllib.request;b=json.load(urllib.request.urlopen('http://127.0.0.1:'+os.environ.get('PORT','4400')+'/health'));raise SystemExit(0 if b['ok'] else 1)"
CMD ["sh", "-c", "exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT}"]
