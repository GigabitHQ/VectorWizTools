# syntax=docker/dockerfile:1
# VectorWiz Tools — Express API + Vite React SPA served from one Node process.
# NOTE: not verified with a local Docker build during the Dec 2026 audit (Docker unavailable).

FROM node:22-bookworm-slim AS build
WORKDIR /app
ENV NODE_OPTIONS=--max-old-space-size=3072
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
# Build-time base path for the SPA (e.g. /tools/ when served at vectorwiz.com/tools)
ARG VITE_BASE_PATH=/
ENV VITE_BASE_PATH=${VITE_BASE_PATH}
RUN npm run build

FROM node:22-bookworm-slim AS runtime
WORKDIR /app
# curl: used by the Instagram downloader fallback scraper. ca-certificates: outbound TLS.
# LibreOffice is NOT installed (very large); the local conversion fallback is therefore unavailable
# and CloudConvert is required for document conversions.
RUN apt-get update \
    && apt-get install -y --no-install-recommends curl ca-certificates \
    && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=5000
# The server bundle keeps packages external and imports vite at module load, so the full
# dependency tree (including devDependencies) is required at runtime.
COPY --from=build /app/package.json /app/package-lock.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
RUN mkdir -p /app/uploads/quote-requests && chown -R node:node /app/uploads
USER node
EXPOSE 5000
# Uses Node's built-in fetch, so no curl/wget dependency for the health check.
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
    CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||5000)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "dist/index.js"]
