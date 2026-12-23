# Status — 2026-12-23

Snapshot after the December 2026 audit (branch `audit/2026-12-hardening`, based on `dev` @ `5b58061`).

## Verification results

| Check | Before (dev) | After (audit branch) |
|---|---|---|
| Install `npm ci` | **FAIL** — `EUSAGE … Missing: canvas@2.11.2 from lock file` (lockfile out of sync) | PASS (lockfile regenerated, additive only) |
| Lint | not configured | not configured |
| Typecheck `npx tsc --noEmit` | FAIL — 3 errors (client: `Progress indicatorClassName` ×2, Instagram `unknown[]`) | PASS |
| Tests `npm test` | no test script / no tests | PASS — 25 tests (node:test + tsx, no DB/network) |
| Build `npm run build` | PASS | PASS |
| Local smoke run of `dist/index.js` (dummy env, unreachable DB) | not run | PASS — `/api/health` 200, `/` 200, SSRF URL on Instagram proxy → 400, security headers present |
| Docker image build | not verified (Docker unavailable) | not verified |
| Running against a database | not run (no prod DB access by policy) | not run |

## Completed / working

- Public tool pages (mostly client-side), server-side conversions via CloudConvert, AI image
  generation, OCR/translation (Gemini), Instagram downloader, quote form with uploads and email,
  admin CMS (tools, SEO, contents, FAQs, internal links, redirects, SEO settings, quotes, users,
  email settings/logs). Behaviour preserved; not exercised end-to-end during the audit.

## Fixed in this audit

| Severity | Fix |
|---|---|
| Critical | Unauthenticated shell command injection + SSRF in `GET /api/instagram-image-proxy` (URL interpolated into a `curl` shell command). Now `execFile` + Instagram CDN allow-list + https only. |
| Critical | Lockfile out of sync → `npm ci` fails → fresh Dokploy/Nixpacks/Docker builds fail (most likely "deployment failed but site is up" cause). |
| High | SSRF in `GET /api/tools/ai-image-proxy` (any URL fetched). Host allow-list, per-redirect validation, image-only, size cap. |
| High | Hard-coded JWT fallback secret (`vectorwiz-cms-secret-key-2026`) → token forgery if `JWT_SECRET` unset in any entry point. Removed; HS256 pinned. |
| High | Stored XSS: FAQ answers and landing SEO content rendered without sanitisation (any CMS role → admin token theft from `localStorage`). DOMPurify added. |
| High | Quote uploads accepted any file type and were served from the app origin (`.html`/`.svg` → stored XSS). Extension allow-list; `/uploads` served with `nosniff`, sandbox CSP and forced download. |
| High | Conversion inputs were written to the publicly served `uploads/` folder. Moved to OS temp dir. |
| High | `db:seed` created `admin/admin123`-style accounts. Now only from `SEED_*_PASSWORD` env vars. |
| Medium | Auth cookie `SameSite=None` (CSRF) with 30-day lifetime → `Lax`, 24h. |
| Medium | Email settings/logs (contain Brevo key, SMTP password) readable by any role → admin only. |
| Medium | Role and password strength not validated on admin user create/update. |
| Medium | HTML injection in quote notification emails → all fields escaped. |
| Medium | Quote PATCH accepted arbitrary body → zod schema. CMS routes strip `id/toolId/createdAt/updatedAt`. |
| Medium | Server listened on `127.0.0.1` by default → unreachable in a container. Production default now `0.0.0.0`. |
| Medium | No health endpoint → `GET /api/health` (no DB). Dockerfile + `.dockerignore` added. |
| Medium | 5xx responses leaked internal error messages; auth response bodies (JWT prefix) were logged. |
| Low | Rate limits on quote form and Instagram endpoints; body size limits; `X-Powered-By` removed; `nosniff`/`Referrer-Policy` headers; `Content-Disposition` header injection/crash on non-ASCII file names. |
| Low | 3 TypeScript errors fixed; unused Replit paste assets removed; `.env.example` completed; `axios` and `pg` (imported by the server but only present transitively) declared in `package.json`. |
| High | `npm audit`: 136 vulnerabilities (9 critical, 86 high) → 41 (3 critical, 17 high) via non-breaking `npm audit fix` and removing the unused `docx-pdf` (html-pdf/phantomjs/request chain). |

## Partial / incomplete

- No migration SQL in the repo (`migrations/meta` references a missing `0000_*.sql`); schema is
  applied with `drizzle-kit push`. Migration history cannot be replayed.
- `pages` and `blogs` tables exist in the schema but have no API routes or UI.
- Uploaded quote files are stored on local disk (`uploads/`) — lost on redeploy unless a volume
  is mounted.
- LibreOffice fallback for conversions only works where LibreOffice is installed (not in the
  Dockerfile image).
- No lint configuration, no CI workflow.

## Known bugs / risks (remaining)

| Severity | Issue |
|---|---|
| High (owner) | Production may still contain the old seeded accounts (`admin/admin123`, `seo_expert/seo123`, `content_writer/writer123`). Check and rotate/delete. |
| Medium | Brevo API key / SMTP password stored in plain text in `email_settings` and returned to the admin UI. |
| Medium | SMTP transport sets `tls.rejectUnauthorized: false`. |
| Medium | `TRUST_PROXY` defaults to `true` until set (rate-limit bypass via `X-Forwarded-For`). |
| Medium | No per-role permissions beyond users/email settings: `seo`/`writer` can delete tools/quotes and read quote PII. CMS bodies have no per-field schema. |
| Medium | Admin JWT kept in `localStorage`. |
| Medium | `GET /api/tools` does 1 + 3×N queries (N+1). |
| Medium | 41 remaining `npm audit` findings (3 critical, 17 high) need major upgrades (see below). |
| Low | Embed form accepts arbitrary CSS via `?css=`; AI image proxy not rate-limited; CORS allow-all by default. |
| Low | `~/.npm` cache on the audit machine had root-owned folders (`EACCES`); unrelated to the repo. |

## npm audit

Before: 136 (9 critical, 86 high, 31 moderate, 10 low). After: 41 (3 critical, 17 high, 15 moderate,
6 low). `npm audit fix --force` was **not** run. Remaining critical/high need major upgrades or have
no fix:

| Package | Severity | Notes |
|---|---|---|
| `jspdf` 3.x | critical | Fix is jspdf 4 (major) — client-side PDF generation in several tools; needs testing. |
| `tar` 6 (via optional `canvas` → `@mapbox/node-pre-gyp`) | critical | Install-time only (canvas build); not used at runtime. |
| `drizzle-orm` 0.39 | high | Fix is 0.45 (major for 0.x); test queries before upgrading. |
| `nodemailer` 8 | high | Fix is 11 (major). |
| `sharp` 0.34 | high | libvips CVEs; fix is 0.35 (major for 0.x). |
| `fabric` 6 (+ `jsdom`/`parse5`) | high | Fix is fabric 7 (major). |
| `zod` 3 | high | Fix is zod 4 (major) — wide API changes. |
| `xlsx` 0.18 | high | No npm fix; SheetJS publishes fixed builds only on its CDN. |
| `epub-gen-memory` (`domutils`), `pptxgenjs` (`image-size`) | high | Fix only via major/downgrade. |

Unused dependencies that could be removed in a follow-up (no imports found; verify first):
`html-to-mobi`, `js-mobi`, `mobi`, `memorystore`, `connect-pg-simple`, `passport`,
`passport-local`, `express-session`, `@google-cloud/storage`, `@paypal/paypal-server-sdk`,
`@uppy/*`, `fontkit`, `onnxruntime-web`, `@replit/vite-plugin-*` (not referenced in
`vite.config.ts`).

## Recommended next steps

1. Owner: verify/rotate seeded admin passwords; set `JWT_SECRET`, `TRUST_PROXY=1`, `CORS_ORIGINS`
   in Dokploy; mount a volume at `/app/uploads`; confirm the Dokploy build type and health path.
2. Merge the regenerated lockfile first — it unblocks `npm ci` builds.
3. Add CI (`npm ci && npm run check && npm test && npm run build`) on PRs to `dev`.
4. Add per-field zod schemas and role permissions for the CMS routes.
5. Encrypt or stop returning stored email credentials; enable SMTP TLS verification.
6. Generate a baseline Drizzle migration and switch to `drizzle-kit migrate`.
7. Batch the tool listing queries (joins or `inArray`).
