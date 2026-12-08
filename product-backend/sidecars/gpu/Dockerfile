# syntax=docker/dockerfile:1
# GPU worker: Wan 2.2 through Diffusers (Apache-2.0), RIFE (MIT) and
# Real-ESRGAN (BSD) ncnn binaries, optional InfiniteTalk / MuseTalk repos.
# Weights download on first use into /models (volume `gpu-models`).
FROM nvidia/cuda:12.4.1-cudnn-runtime-ubuntu22.04

ARG RIFE_VERSION=20221029
ARG REALESRGAN_VERSION=v0.2.0
ARG WITH_INFINITETALK=0
ARG WITH_MUSETALK=0
# Talking-head repos are cloned at a pinned, reviewed commit: their HEAD can change under the build.
ARG INFINITETALK_REF=
ARG MUSETALK_REF=
ENV DEBIAN_FRONTEND=noninteractive PYTHONUNBUFFERED=1

RUN apt-get update && apt-get install -y --no-install-recommends \
      python3.11 python3.11-venv python3-pip ffmpeg git curl unzip ca-certificates libvulkan1 libgl1 libglib2.0-0 \
    && rm -rf /var/lib/apt/lists/* \
    && ln -sf /usr/bin/python3.11 /usr/local/bin/python

RUN curl -fsSL -o /tmp/rife.zip "https://github.com/nihui/rife-ncnn-vulkan/releases/download/${RIFE_VERSION}/rife-ncnn-vulkan-${RIFE_VERSION}-ubuntu.zip" \
    && unzip -q /tmp/rife.zip -d /opt && mv /opt/rife-ncnn-vulkan-${RIFE_VERSION}-ubuntu /opt/rife && rm /tmp/rife.zip \
    && curl -fsSL -o /tmp/esrgan.zip "https://github.com/xinntao/Real-ESRGAN-ncnn-vulkan/releases/download/${REALESRGAN_VERSION}/realesrgan-ncnn-vulkan-${REALESRGAN_VERSION}-ubuntu.zip" \
    && mkdir -p /opt/realesrgan && unzip -q /tmp/esrgan.zip -d /opt/realesrgan && rm /tmp/esrgan.zip \
    && chmod +x /opt/rife/rife-ncnn-vulkan /opt/realesrgan/realesrgan-ncnn-vulkan

WORKDIR /app
COPY requirements.txt ./
RUN python -m pip install --no-cache-dir -r requirements.txt

# Talking-head repos (their own requirements; weights fetched by their docs into /models).
RUN if [ "$WITH_INFINITETALK" = "1" ]; then [ -n "$INFINITETALK_REF" ] || { echo "Set INFINITETALK_REF to a reviewed commit"; exit 1; } \
      && git clone https://github.com/MeiGen-AI/InfiniteTalk /opt/InfiniteTalk && git -C /opt/InfiniteTalk checkout --quiet "$INFINITETALK_REF" \
      && python -m pip install --no-cache-dir -r /opt/InfiniteTalk/requirements.txt \
      && ln -s /models/infinitetalk /opt/InfiniteTalk/weights; fi
RUN if [ "$WITH_MUSETALK" = "1" ]; then [ -n "$MUSETALK_REF" ] || { echo "Set MUSETALK_REF to a reviewed commit"; exit 1; } \
      && git clone https://github.com/TMElyralab/MuseTalk /opt/MuseTalk && git -C /opt/MuseTalk checkout --quiet "$MUSETALK_REF" \
      && python -m pip install --no-cache-dir -r /opt/MuseTalk/requirements.txt \
      && ln -s /models/musetalk /opt/MuseTalk/models; fi

COPY app ./app
RUN useradd --create-home --uid 10002 gpu && mkdir -p /models && chown -R gpu /app /models
USER gpu
ENV SIDECAR_REQUIRE_TOKEN=1 PORT=4300 HF_HOME=/models/hf GPU_LORA_DIR=/models/loras \
    RIFE_BIN=/opt/rife/rife-ncnn-vulkan REALESRGAN_BIN=/opt/realesrgan/realesrgan-ncnn-vulkan
EXPOSE 4300
HEALTHCHECK --interval=60s --timeout=10s --start-period=60s --retries=3 \
  CMD python -c "import os,urllib.request;urllib.request.urlopen('http://127.0.0.1:'+os.environ.get('PORT','4300')+'/health')"
CMD ["sh", "-c", "exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT}"]
