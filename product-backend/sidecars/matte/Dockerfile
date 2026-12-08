# syntax=docker/dockerfile:1
# Avatar matte sidecar: BiRefNet lite (MIT) through rembg (MIT) on onnxruntime
# CPU, u2netp (Apache-2.0) fallback, DINOv2 small (Apache-2.0, ONNX) likeness.
# Weights download once to /models (volume).
FROM python:3.12-slim-bookworm

WORKDIR /app
COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

COPY app ./app
RUN useradd --create-home --uid 10001 matte && mkdir -p /models && chown -R matte /app /models
USER matte
ENV PORT=4410 PYTHONUNBUFFERED=1 U2NET_HOME=/models OMP_NUM_THREADS=4
EXPOSE 4410
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD python -c "import json,os,urllib.request;b=json.load(urllib.request.urlopen('http://127.0.0.1:'+os.environ.get('PORT','4410')+'/health'));raise SystemExit(0 if b['ok'] else 1)"
CMD ["sh", "-c", "python -c \"import os,urllib.request;p=os.path.join(os.environ['U2NET_HOME'],'dinov2-small-quantized.onnx');os.path.exists(p) or urllib.request.urlretrieve('https://huggingface.co/Xenova/dinov2-small/resolve/main/onnx/model_quantized.onnx',p)\" ; exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT}"]
