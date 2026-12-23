# Architecture

## Overview

A single Node.js process (Express) serves the JSON API under `/api`, uploaded files under
`/uploads`, Socket.IO under `/api/socket.io`, and the built React SPA for every other path.
In development Vite runs as Express middleware (`server/vite.ts`); in production the static
build in `dist/public` is served.

The app is usually mounted at a sub-path (`BASE_PATH=/tools`, `VITE_BASE_PATH=/tools/`). Unless
`PROXY_STRIPS_PREFIX=true`, `server/index.ts` strips the prefix from incoming URLs; the client
prefixes API calls via `prefixUrl()` in `client/src/lib/queryClient.ts`.

```mermaid
flowchart LR
  Browser -->|SPA, /api, /uploads| Express
  subgraph Node process
    Express --> Routes[server/routes.ts + controllers]
    Routes --> Storage[server/storage.ts - Drizzle]
    Routes --> Email[emailService - Brevo API / SMTP]
    Routes --> AI[aiImageService - OpenAI/Gemini/Stability/Replicate/Pollinations]
    Routes --> CC[pdfTools/cloudConvert controllers]
    Routes --> IG[instagramController - 3rd-party APIs + curl]
    Express --> IO[Socket.IO admins room]
  end
  Storage --> PG[(PostgreSQL)]
  CC --> CloudConvert[(CloudConvert API)]
  CC -.fallback.-> LibreOffice[(local soffice, if installed)]
```

## Client (`client/src`)

- `App.tsx` – Wouter routes. Public tool pages at `/tools/<slug>` (lazy pages in
  `pages/tools/*`), landing page `/`, admin pages under `/admin/*` (guarded by `use-auth`),
  `/login`, `/embed/quote-form`.
- Most image/PDF tools run fully in the browser (canvas, pdf-lib, pdfjs, tesseract.js,
  @imgly/background-removal, jszip, ...). Server-assisted tools: Word/PDF/PPTX conversion,
  e-book conversion, VSDX, Outlook, TIFF, OCR/translate image, AI image generator, Instagram
  downloader, turnaround estimator.
- Auth: the admin JWT is stored in `localStorage` (`auth-token`) and sent as a Bearer header by
  `apiRequest`/`getQueryFn`; the server also sets an httpOnly `token` cookie.
- Socket.IO client (`lib/socket.ts`) receives `new_quote_request`, `update_quote_request`,
  `delete_quote_request` events (admin role only).

## Server (`server/`)

| File | Responsibility |
|---|---|
| `index.ts` | dotenv, zod env validation (exits if required vars missing), security headers, CORS, body limits, `/uploads` static (sandboxed), BASE_PATH stripping, request logging, error handler, listen |
| `routes.ts` | Registers all routes, Socket.IO auth, health endpoint, CMS/SEO/redirect/email-settings routes, upload error handler |
| `controllers/auth.controller.ts` | login, me, logout, admin user CRUD |
| `controllers/quote.controller.ts` | public quote submission (rate-limited, multer disk uploads), admin list/update/delete |
| `controllers/ai.controller.ts` | AI image generation, allow-listed image download proxy, generation history |
| `controllers/instagramController.ts` | Instagram media lookup (third-party APIs, then curl scraping), CDN image proxy |
| `controllers/upload.controller.ts` | multer config for quote attachments (`uploads/quote-requests`) |
| `pdfToolsController.ts` / `cloudConvertController.ts` | CloudConvert jobs with LibreOffice fallback; temp files in OS temp dir |
| `aiImageService.ts` | Provider integrations (OpenAI, Stability, Replicate, Gemini, Pollinations) and Gemini OCR/translation |
| `emailService.ts` | Brevo API first, SMTP (nodemailer) fallback; logs to `email_logs` |
| `storage.ts` | `DatabaseStorage` – all Drizzle queries |
| `toolController.ts` / `toolService.ts` | Tool CRUD |
| `security.ts` | Pure helpers: HTML escaping, URL allow-lists, upload extension allow-list, Content-Disposition, env parsing |
| `seed.ts` | Seeds tool catalogue and optional users (`npm run db:seed`) |

## Third-party integrations

CloudConvert (`CLOUDCONVERT_API_KEY`, required at boot), Brevo (`BREVO_*` or DB email settings),
OpenAI, Google Gemini, Stability AI, Replicate, Pollinations (no key), Instagram scrapers
(`backend1.tioo.eu.org`, `api.vkrfork.com`, `api.kiryuu.id` – unofficial third parties).

## Data flow: quote request

1. Visitor submits the form (multipart) → `POST /api/quote-requests` (rate limit 20/h/IP,
   max 10 files × 20 MB, extension allow-list).
2. zod validation → row inserted in `quote_requests` with `/uploads/quote-requests/...` URLs.
3. Notification + confirmation emails sent in the background (HTML-escaped templates).
4. `new_quote_request` emitted to the Socket.IO `admins` room.
