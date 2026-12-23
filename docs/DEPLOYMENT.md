# Deployment

## Build & run

| Step | Command |
|---|---|
| Install | `npm ci` |
| Build | `npm run build` → `dist/public` (SPA) + `dist/index.js` (server, packages external) |
| Start | `npm start` (= `NODE_ENV=production node dist/index.js`) |

The server bundle keeps npm packages external and imports `vite` at load time, so the **full**
`node_modules` (including devDependencies) must be present at runtime. Do not use
`npm ci --omit=dev` / `npm prune --production`.

Build-time variables: `VITE_BASE_PATH` (e.g. `/tools/`) and optionally `VITE_API_URL`. They are baked
into the SPA, so they must be set as **build args / build env** in Dokploy, not only runtime env.

## Docker

A multi-stage `Dockerfile` (Node 22 slim) was added in the Dec 2026 audit. It has **not** been
built locally (Docker unavailable during the audit) — verify with a Dokploy build before switching.

- Runs as the non-root `node` user, `HOST=0.0.0.0`, `PORT=5000`, `EXPOSE 5000`.
- Installs `curl` (Instagram fallback scraper) and CA certificates. LibreOffice is **not**
  installed, so the local conversion fallback is unavailable; CloudConvert must be configured.
- `HEALTHCHECK` uses Node's `fetch` against `/api/health` (no curl/wget dependency), 30s start period.
- `.dockerignore` keeps `.env`, `node_modules`, `.git`, `dist`, `uploads` out of the build context.

```bash
docker build --build-arg VITE_BASE_PATH=/tools/ -t vectorwiz-tools .
docker run --env-file .env -p 5000:5000 -v vwt-uploads:/app/uploads vectorwiz-tools
```

## Dokploy settings (expected)

| Setting | Value |
|---|---|
| Source | GitHub `GigabitHQ/VectorWizTools`, branch `dev` (or the release branch you deploy) |
| Build type | Dockerfile (recommended, `./Dockerfile`) — or Nixpacks (current setup is unknown; see below) |
| Build args | `VITE_BASE_PATH=/tools/` (if served at `/tools`) |
| Container port | `5000` |
| Health check path | `/api/health` (returns 200 without DB access) |
| Volume | Mount persistent storage at `/app/uploads` — quote attachments are written there and are otherwise lost on every redeploy |
| Env (required) | `DATABASE_URL`, `JWT_SECRET`, `CLOUDCONVERT_API_KEY`, `NODE_ENV=production` |
| Env (recommended) | `HOST=0.0.0.0`, `PORT=5000`, `BASE_PATH=/tools`, `TRUST_PROXY=1`, `FRONTEND_URL`, `APP_URL`, `BREVO_*`, AI provider keys, `CORS_ORIGINS` |

### Sub-path routing

If Traefik/Nginx forwards `vectorwiz.com/tools/*` **with** the prefix, leave
`PROXY_STRIPS_PREFIX` unset and set `BASE_PATH=/tools`. If the proxy strips `/tools`, set
`PROXY_STRIPS_PREFIX=true`. `VITE_BASE_PATH` must match the public path either way.

## Likely causes of "deployment failed but site is up"

Reviewed statically (no Dokploy API/log access during the audit):

0. **`package-lock.json` was out of sync with `package.json` (most likely cause of failed builds).**
   On `dev`, `npm ci` aborts with `EUSAGE ... Missing: canvas@2.11.2 from lock file` (43 missing
   entries: the optional `canvas` dependency tree of `fabric`). Nixpacks and the Dockerfile both
   run `npm ci` when a lockfile exists, so every fresh build fails while the previously deployed
   container keeps serving traffic. The audit branch regenerates the lockfile (additive only, no
   version changes) and `npm ci` now succeeds locally (npm 11). Not verified on Dokploy itself.
1. **Bind address.** Before this audit the server defaulted to `HOST=127.0.0.1`. Inside a
   container that is unreachable from Traefik and from any health check unless `HOST=0.0.0.0`
   was set in Dokploy. Production now defaults to `0.0.0.0`.
2. **No health endpoint / no Dockerfile.** Without a Dockerfile, Dokploy used Nixpacks (or
   similar) defaults and there was no lightweight endpoint to probe; a check against `/` serves
   the full SPA HTML. `/api/health` now exists.
3. **Env validation exits the process.** `server/index.ts` calls `process.exit(1)` if
   `DATABASE_URL`, `JWT_SECRET` or `CLOUDCONVERT_API_KEY` is missing. A new container that lacks one
   of them crash-loops while the previous container keeps serving — exactly "failed but online".
4. **Build-time env.** `VITE_BASE_PATH` missing at build time produces a SPA with wrong asset
   paths; runtime-only env does not fix it.
5. **Noisy rate-limit validation error.** With `TRUST_PROXY` unset (`trust proxy = true`),
   express-rate-limit logs `ERR_ERL_PERMISSIVE_TRUST_PROXY` on the first request. It is not fatal,
   but it looks like a crash in Dokploy logs. Set `TRUST_PROXY=1` behind Traefik.
6. **Ephemeral uploads.** Not a deploy failure, but each redeploy wipes `uploads/` unless a volume
   is mounted.

## CI/CD

No GitHub Actions workflows exist. Recommended: a workflow running `npm ci`, `npm run check`,
`npm test`, `npm run build` on PRs to `dev`.

## Backup & recovery

- Database: rely on the Postgres provider's backups (Neon PITR or Dokploy Postgres backups —
  confirm which is in use). Take a manual dump before any schema change (`db:push`).
- Uploads: back up the `/app/uploads` volume (quote attachments contain customer files).
- Rollback: redeploy the previous image/commit in Dokploy; the app is stateless apart from DB and
  uploads.
