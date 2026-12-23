# Security

## Authentication & authorization

- Admin users live in `users` (bcrypt, cost 10). Login: `POST /api/auth/login` (15 attempts/hour/IP).
- JWT (HS256, 24h) signed with `JWT_SECRET`. There is **no fallback secret**: the server refuses to
  boot without it, and `authUtils` throws if it is missing. Verification pins `HS256`.
- Token transport: Bearer header (client keeps it in `localStorage`) or httpOnly `token` cookie
  (`Secure` in production, `SameSite=Lax`, 24h). `Lax` stops the cookie being sent on cross-site
  POSTs, which closes the CSRF path that existed with `SameSite=None`.
- `protect` accepts any valid token; `restrictTo("admin")` / inline checks gate user management
  and email settings. Roles: `admin`, `seo`, `writer` (validated on create/update).
- Password policy (profile change and admin-created users): ≥10 chars, ≥1 digit, ≥1 special char.
- Socket.IO connections require an admin JWT.

## Input handling & injection

- Request bodies: zod on login, quote submission/update, tool create/update, email settings.
  JSON and urlencoded bodies are capped at 1 MB.
- Shell: the Instagram scraper/proxy run `curl` via `execFile` with an argument array (no shell),
  https-only (`--proto =https`), TLS verification on. Previously the proxy interpolated the
  user-supplied URL into a shell command (unauthenticated RCE) — fixed.
- SSRF: `GET /api/instagram-image-proxy` only accepts `https://*.cdninstagram.com|*.fbcdn.net`;
  `GET /api/tools/ai-image-proxy` only accepts known AI image hosts, re-validates every redirect,
  requires an `image/*` response and caps size at 25 MB.
- Email templates HTML-escape all user-supplied quote fields.
- CMS HTML (tool contents, FAQ answers, landing intro/bottom content) is sanitised with DOMPurify
  before `dangerouslySetInnerHTML`. FAQ answers and landing content were previously rendered raw
  (stored XSS by any CMS user against visitors and admins) — fixed.
- CMS write routes strip `id`, `toolId`, `createdAt`, `updatedAt` from request bodies
  (`stripProtectedFields`), so a client cannot re-key rows or move FAQs/links between tools.
- Request logging never includes `/api/auth/*` response bodies (JWTs).
- Download filenames go through `contentDisposition()` (ASCII fallback + RFC 5987), so user file
  names cannot inject headers or crash the response.

## Uploads

- Quote attachments: extension allow-list (images, PDF, AI, EPS, SVG, PSD, CDR, DXF, ZIP), 20 MB
  each, max 10 files, random file names, rate limit 20 submissions/hour/IP.
- `/uploads` is served with `X-Content-Type-Options: nosniff`, `Content-Security-Policy: sandbox …`
  (except PDFs) and `Content-Disposition: attachment` for anything that is not a plain image/PDF,
  so an uploaded SVG/HTML cannot run script on the app origin.
- Conversion inputs are written to the OS temp dir (not the public `/uploads`) and deleted after
  each request.

## Transport & headers

- `X-Powered-By` removed; `X-Content-Type-Options: nosniff` and `Referrer-Policy:
  strict-origin-when-cross-origin` on all responses. `X-Frame-Options`/`frame-ancestors` are not
  set because `/embed/quote-form` is intended to be iframed by other sites.
- CORS: `CORS_ORIGINS` (comma-separated) restricts origins; unset keeps the legacy allow-all
  (no credentials).
- `TRUST_PROXY`: unset keeps legacy `true`, which lets clients spoof `X-Forwarded-For` and evade the
  per-IP rate limits. Set it to the number of proxy hops in production (e.g. `1` behind Traefik).

## Secrets & environment

Required: `DATABASE_URL`, `JWT_SECRET`, `CLOUDCONVERT_API_KEY` (validated at boot by zod in
`server/index.ts`). Optional: AI provider keys, Brevo, `FRONTEND_URL`, `APP_URL`, `CORS_ORIGINS`,
`TRUST_PROXY`, `AI_IMAGE_PROXY_ALLOWED_HOSTS`, `SEED_*_PASSWORD`. See `.env.example`.
No secrets were found committed in the tracked tree or added-file history during the Dec 2026 audit.
`npm run db:seed` no longer creates `admin/admin123`-style default accounts; it only creates users
whose `SEED_*_PASSWORD` env var is set.

## Known limitations / outstanding issues

| Severity | Issue |
|---|---|
| High (owner check) | Earlier seed runs created `admin/admin123`, `seo_expert/seo123`, `content_writer/writer123`. If these accounts exist in production, change their passwords or delete them. |
| Medium | Brevo API key and SMTP password are stored in plain text in `email_settings` and returned to the admin UI by `GET /api/email-settings`. |
| Medium | SMTP transport uses `tls.rejectUnauthorized: false` (MITM possible on SMTP). |
| Medium | `TRUST_PROXY` defaults to `true` (rate limit bypass) until configured. |
| Medium | Admin CMS routes (`/api/tools/:id/seo`, `/contents`, FAQs, internal links, redirects, SEO settings) have no per-field zod schema (protected keys are stripped, other columns are accepted as sent). `seo`/`writer` roles can also delete quotes and tools and read all quote requests (customer PII) — no per-role permissions beyond users/email settings (product decision). |
| Medium | Admin JWT stored in `localStorage` (readable by any XSS on the origin). |
| Low | Instagram lookups depend on unofficial third-party APIs that receive the post URL. |
| Low | CORS allow-all by default; conversion endpoints can be used from any site (rate-limited). |
| Low | No CSP on the SPA itself; no account lockout beyond the login rate limit. |
| Low | `/embed/quote-form?css=<base64>` injects arbitrary CSS from the URL into the page (CSS only — a `<style>` element's content is not parsed as HTML — but it allows restyling/defacing a link someone is tricked into opening). |
| Low | `GET /api/tools/ai-image-proxy` has no rate limit (host allow-list limits abuse to the AI providers). |
| Low | `npm audit` findings: see docs/STATUS.md. |
