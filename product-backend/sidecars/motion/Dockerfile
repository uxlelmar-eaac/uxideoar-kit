# syntax=docker/dockerfile:1
# Render sidecar: canvas (Skia) + FFmpeg + Rhubarb Lip Sync. No browser.
ARG NODE_IMAGE=node:24.19.0-bookworm-slim

FROM ${NODE_IMAGE} AS deps
WORKDIR /app
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile --prod

FROM ${NODE_IMAGE} AS rhubarb
ARG RHUBARB_VERSION=1.14.0
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl unzip \
    && rm -rf /var/lib/apt/lists/*
RUN curl -fsSL -o /tmp/rhubarb.zip \
      "https://github.com/DanielSWolf/rhubarb-lip-sync/releases/download/v${RHUBARB_VERSION}/Rhubarb-Lip-Sync-${RHUBARB_VERSION}-Linux.zip" \
    && unzip -q /tmp/rhubarb.zip -d /tmp \
    && mv "/tmp/Rhubarb-Lip-Sync-${RHUBARB_VERSION}-Linux" /opt/rhubarb

FROM ${NODE_IMAGE}
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends \
      ffmpeg \
      fonts-lato \
      fonts-dejavu-core \
      fonts-comic-neue \
    && rm -rf /var/lib/apt/lists/*
COPY --from=rhubarb /opt/rhubarb /opt/rhubarb
COPY --from=deps /app/node_modules ./node_modules
COPY package.json ./
COPY src ./src
ENV NODE_ENV=production \
    PORT=4100 \
    RHUBARB_PATH=/opt/rhubarb/rhubarb
USER node
EXPOSE 4100
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||4100)+'/health').then(r=>r.json()).then(b=>process.exit(b.ok?0:1)).catch(()=>process.exit(1))"
ENV SIDECAR_REQUIRE_TOKEN=1
CMD ["node", "src/server.ts"]
