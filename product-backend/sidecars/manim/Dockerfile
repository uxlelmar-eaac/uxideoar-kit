# syntax=docker/dockerfile:1
# Diagram sidecar: Manim Community (MIT) + FastAPI. LaTeX is optional
# (WITH_LATEX=0 builds a smaller image; formulas then use plain text).
FROM python:3.12-slim-bookworm

ARG WITH_LATEX=1
RUN apt-get update && apt-get install -y --no-install-recommends \
      build-essential pkg-config libcairo2-dev libpango1.0-dev ffmpeg fonts-lato fonts-dejavu-core \
    && if [ "$WITH_LATEX" = "1" ]; then apt-get install -y --no-install-recommends \
         texlive-latex-base texlive-latex-extra texlive-fonts-recommended dvisvgm; fi \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt \
    && apt-get purge -y build-essential pkg-config && apt-get autoremove -y

COPY app ./app
RUN useradd --create-home --uid 10001 manim && chown -R manim /app
USER manim
ENV SIDECAR_REQUIRE_TOKEN=1 PORT=4200 PYTHONUNBUFFERED=1
EXPOSE 4200
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD python -c "import json,os,urllib.request;b=json.load(urllib.request.urlopen('http://127.0.0.1:'+os.environ.get('PORT','4200')+'/health'));raise SystemExit(0 if b['ok'] else 1)"
CMD ["sh", "-c", "exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT}"]
