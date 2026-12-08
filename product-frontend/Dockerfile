# -----------------------------------------------
# Etapa 1: Instalación de dependencias
# -----------------------------------------------
# Solo se copian los manifiestos: mientras pnpm-lock.yaml no cambie, esta
# capa se reutiliza y no se vuelven a descargar las dependencias.
FROM node:24.19.0-alpine AS deps
WORKDIR /app
RUN apk add --no-cache libc6-compat
# pnpm vía Corepack, pineado por `packageManager` en package.json.
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
# `install --frozen-lockfile` y nada más: instalar sin lock verificado podría
# construir la imagen con versiones distintas a las verificadas.
RUN pnpm install --frozen-lockfile

# -----------------------------------------------
# Etapa 2: Construcción de la aplicación
# -----------------------------------------------
FROM node:24.19.0-alpine AS builder
WORKDIR /app
RUN apk add --no-cache libc6-compat
# `corepack enable` también aquí: cada stage parte de la imagen base limpia y
# sin el shim de pnpm (el del stage deps no se hereda), así que `pnpm run
# build` fallaría con «pnpm: not found» (exit 127) en buildah/podman.
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable
COPY --from=deps /app/node_modules ./node_modules
COPY . .

# TODA variable NEXT_PUBLIC_* se incrusta en el bundle EN TIEMPO DE BUILD: si no
# está presente aquí, el contenedor arrancará con los valores por defecto de
# src/site.config.ts por mucho que se pase luego por `environment`.
ARG PORT=3005
ARG NEXT_PUBLIC_URL_BACK

# Identidad y SEO del sitio (ver src/site.config.ts).
ARG NEXT_PUBLIC_SITE_NAME
ARG NEXT_PUBLIC_SITE_TITLE
ARG NEXT_PUBLIC_SITE_DESCRIPTION
ARG NEXT_PUBLIC_SITE_TAGLINE
ARG NEXT_PUBLIC_SITE_KEYWORDS
ARG NEXT_PUBLIC_SITE_ORGANIZATION
ARG NEXT_PUBLIC_SITE_URL
ARG NEXT_PUBLIC_SITE_LOCALE
ARG NEXT_PUBLIC_SITE_THEME_COLOR
ARG NEXT_PUBLIC_ALLOW_INDEXING
ARG NEXT_PUBLIC_GA_MEASUREMENT_ID
ARG NEXT_PUBLIC_DISABLE_PWA
# Modo HTTP local del Kit: sin upgrade-insecure-requests ni HSTS en la CSP
# (la UI llega por http://127.0.0.1, no hay TLS).
ARG NEXT_PUBLIC_LOCAL_HTTP_MODE=false
# Kit local: sin login en el bundle del cliente.
ARG NEXT_PUBLIC_KIT_LOCAL_MODE=false

ENV PORT=$PORT
ENV NEXT_PUBLIC_URL_BACK=$NEXT_PUBLIC_URL_BACK
ENV NEXT_PUBLIC_SITE_NAME=$NEXT_PUBLIC_SITE_NAME
ENV NEXT_PUBLIC_SITE_TITLE=$NEXT_PUBLIC_SITE_TITLE
ENV NEXT_PUBLIC_SITE_DESCRIPTION=$NEXT_PUBLIC_SITE_DESCRIPTION
ENV NEXT_PUBLIC_SITE_TAGLINE=$NEXT_PUBLIC_SITE_TAGLINE
ENV NEXT_PUBLIC_SITE_KEYWORDS=$NEXT_PUBLIC_SITE_KEYWORDS
ENV NEXT_PUBLIC_SITE_ORGANIZATION=$NEXT_PUBLIC_SITE_ORGANIZATION
ENV NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL
ENV NEXT_PUBLIC_SITE_LOCALE=$NEXT_PUBLIC_SITE_LOCALE
ENV NEXT_PUBLIC_SITE_THEME_COLOR=$NEXT_PUBLIC_SITE_THEME_COLOR
ENV NEXT_PUBLIC_ALLOW_INDEXING=$NEXT_PUBLIC_ALLOW_INDEXING
ENV NEXT_PUBLIC_GA_MEASUREMENT_ID=$NEXT_PUBLIC_GA_MEASUREMENT_ID
ENV NEXT_PUBLIC_DISABLE_PWA=$NEXT_PUBLIC_DISABLE_PWA
ENV NEXT_PUBLIC_LOCAL_HTTP_MODE=$NEXT_PUBLIC_LOCAL_HTTP_MODE
ENV NEXT_PUBLIC_KIT_LOCAL_MODE=$NEXT_PUBLIC_KIT_LOCAL_MODE


ENV NEXT_TELEMETRY_DISABLED=1
RUN pnpm run build

# -----------------------------------------------
# Etapa 3: Contenedor de producción
# -----------------------------------------------
FROM node:24.19.0-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1

# dumb-init como PID 1: reenvía SIGTERM/SIGINT al proceso de Node y adopta los
# huérfanos. Sin él, `docker stop` acaba matando el contenedor a lo bruto.
RUN apk add --no-cache dumb-init

RUN addgroup --system --gid 1001 nodejs \
  && adduser --system --uid 1001 --ingroup nodejs nextjs

# `next.config.ts` usa `output: 'standalone'`: el servidor y SUS dependencias
# mínimas ya vienen empaquetados en .next/standalone, así que no se copian ni
# node_modules completo ni el .next entero (imagen mucho más pequeña).
# El `--chown` evita un `chown -R` posterior, que duplicaría la capa.
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=builder --chown=nextjs:nodejs /app/public ./public

USER nextjs

ARG PORT=3005
ENV PORT=$PORT
# Sin HOSTNAME el servidor standalone escucha solo en localhost y el contenedor
# queda inalcanzable desde fuera.
ENV HOSTNAME=0.0.0.0

EXPOSE $PORT

# Forma shell a propósito: hay que expandir $PORT en tiempo de ejecución.
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider "http://127.0.0.1:${PORT}/login" || exit 1

ENTRYPOINT ["dumb-init", "--"]
CMD ["node", "server.js"]
