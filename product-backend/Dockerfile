# syntax=docker/dockerfile:1

# Imagen base pineada a versión de parche (no a la etiqueta móvil `24-slim`).
# Node 24 es el mismo que corre CI. TODO: fijar también el digest
# (node:24.19.0-bookworm-slim@sha256:<digest>) al publicar la imagen.
ARG NODE_IMAGE=node:24.19.0-bookworm-slim

# ─────────────────────────────────────────────────────────────
# ETAPA 1: build (incluye devDependencies)
# ─────────────────────────────────────────────────────────────
FROM ${NODE_IMAGE} AS builder
WORKDIR /app

# pnpm vía Corepack, pineado por `packageManager` en package.json (sin prompt
# de descarga en builds no interactivos).
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable

# Toolchain nativo ANTES de copiar los manifiestos: esta capa casi nunca cambia,
# así que no invalida la caché al tocar dependencias o código.
RUN apt-get update && apt-get install -y --no-install-recommends \
    python3 \
    make \
    g++ \
    ca-certificates \
    && rm -rf /var/lib/apt/lists/*

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

# `prisma generate` NO necesita una base de datos real ni el fichero
# .env.production (que además ya no entra en el contexto de build: ver
# .dockerignore). Se usa una URL de relleno solo para satisfacer el parser.
ARG DATABASE_URL="postgresql://placeholder:placeholder@localhost:5432/placeholder?schema=public"
COPY prisma ./prisma
RUN pnpm exec prisma generate

COPY . .
RUN pnpm run build

# Poda de devDependencies EN EL BUILDER: la etapa final copia este
# node_modules ya limpio. (El bug anterior era hacer la poda en la etapa final
# y acto seguido sobrescribir node_modules con el del builder, anulando la
# poda y metiendo todas las devDependencies en la imagen.)
RUN pnpm prune --prod

# ─────────────────────────────────────────────────────────────
# ETAPA 2: runtime (solo dependencias de producción)
# ─────────────────────────────────────────────────────────────
FROM ${NODE_IMAGE}
WORKDIR /app

# Utilidades de runtime + dumb-init como PID 1 (reenvía SIGTERM/SIGINT al
# proceso de Node para que el apagado sea limpio y no lo mate el timeout).
# El render necesita ffmpeg/ffprobe, la fuente DejaVu de los subtítulos y
# edge-tts (Python) para la voz; openssl lo pide el motor de Prisma y unzip el
# instalador de agentes por suscripción.
ARG EDGE_TTS_VERSION=7.3.1
RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    netcat-openbsd \
    dumb-init \
    openssl \
    ca-certificates \
    ffmpeg \
    fonts-dejavu-core \
    python3 \
    python3-venv \
    unzip \
    && python3 -m venv /opt/edge-tts \
    && /opt/edge-tts/bin/pip install --no-cache-dir "edge-tts==${EDGE_TTS_VERSION}" \
    && rm -rf /var/lib/apt/lists/*

# Usuario no root
RUN groupadd -r appgroup && useradd -r -g appgroup appuser

# El stage de release invoca scripts con el npm del runtime (`npm run …`,
# `npx prisma …`): npm ejecuta scripts sobre el layout de node_modules de pnpm
# sin problema, así que no hace falta instalar pnpm en la imagen final.
COPY package.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/prisma ./prisma
COPY scripts/subscription-agents.mjs ./scripts/subscription-agents.mjs
# Catálogo de fuentes de subtítulos (OFL/Apache, cada una con su LICENSE.txt).
COPY assets/subtitle-fonts ./assets/subtitle-fonts
COPY entrypoint.sh healthcheck.sh ./
# /data/media concentra todo el multimedia; /data/agents queda aparte.
RUN chmod +x entrypoint.sh healthcheck.sh \
    && mkdir -p /data/media/renders /data/media/assets /data/media/studio /data/media/avatars /data/agents \
    && chown -R appuser:appgroup /app /data

ENV NODE_ENV=production
ENV PORT=4005
# El frontend llega desde otro contenedor (IP privada): se confía en ese salto
# para que el límite por IP vea al cliente real y no al contenedor de Next.
ENV TRUST_PROXY="loopback, uniquelocal"
ENV RENDER_TTS_BIN=/opt/edge-tts/bin/edge-tts \
    RENDER_FONT_FILE=/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf \
    STORAGE_LOCAL_DIR=/data/media \
    RENDER_WORKSPACE_DIR=/data/media/renders \
    ASSETS_DIR=/data/media/assets \
    STUDIO_STORAGE_DIR=/data/media/studio \
    AVATARS_STORAGE_DIR=/data/media/avatars \
    AI_AGENTS_HOME=/data/agents \
    AI_AGENTS_SCRIPT=/app/scripts/subscription-agents.mjs \
    SUBTITLE_FONTS_DIR=/app/assets/subtitle-fonts \
    SUBTITLE_FONTS_STORAGE_DIR=/data/media/assets/subtitle-fonts
EXPOSE 4005

USER appuser

HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 \
    CMD ["./healthcheck.sh"]

ENTRYPOINT ["/usr/bin/dumb-init", "--"]
CMD ["./entrypoint.sh"]
