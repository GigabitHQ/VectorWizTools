# API

All paths are relative to the app root (prefix with `BASE_PATH`, e.g. `/tools/api/...`, when
deployed at a sub-path). JSON unless noted. Auth column:

- **public** – no auth
- **jwt** – `protect`: `Authorization: Bearer <token>` or `token` cookie (any role)
- **admin** – jwt + role `admin`

Error bodies are `{ error: string }` or `{ message: string }` (inconsistent, historical). 5xx
responses from the global error handler return a generic message.

## Health

| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/api/health` | public | `{ status: "ok", uptime }`, no DB access. Use for Docker/Dokploy health checks. |

## Auth & users

| Method | Path | Auth | Input | Output / errors |
|---|---|---|---|---|
| POST | `/api/auth/login` | public (15/h/IP) | `{ username, password }` | `{ user, token }` + httpOnly `token` cookie (SameSite=Lax, 24h); 401 invalid, 400 zod |
| GET | `/api/auth/me` | jwt | – | `{ id, username, role, name, email }` |
| PATCH | `/api/auth/me` | jwt | `{ username?, name?, email?, password?, oldPassword? }` | updated user; 400 if wrong old password / weak password |
| POST | `/api/auth/logout` | public | – | clears cookie |
| GET | `/api/users` | admin | – | users without password hashes |
| POST | `/api/users` | admin | `{ username, password, email?, name?, role? }` | 201 user; 400 duplicate / weak password (≥10 chars, number, special) / invalid role |
| PATCH | `/api/users/:id` | admin | `{ username?, email?, name?, password?, role? }` | user; 400 invalid role / weak password |
| DELETE | `/api/users/:id` | admin | – | 204; 400 when deleting yourself |

Roles: `admin`, `seo`, `writer`. Socket.IO (`/api/socket.io`) requires an admin JWT in
`auth.token` or the `Authorization` header.

## Quote requests

| Method | Path | Auth | Input | Output |
|---|---|---|---|---|
| POST | `/api/quote-requests` | public (20/h/IP) | multipart: `firstName, lastName, email, projectDetails (≥10), numberOfFiles?, turnaroundTime?, files[] (≤10 × 20 MB; jpg/jpeg/png/gif/webp/bmp/tif/tiff/heic/pdf/ai/eps/svg/psd/cdr/dxf/zip)` | created row; 400 zod / upload rejected, 415 unsupported type, 413 too large |
| GET | `/api/quote-requests` | jwt | – | latest 100 |
| PATCH | `/api/quote-requests/:id` | jwt | `{ status?, firstName?, lastName?, email?, projectDetails?, numberOfFiles?, turnaroundTime? }` (strict) | updated row; 400 unknown fields |
| DELETE | `/api/quote-requests/:id` | jwt | – | 204 |

## Tools (catalogue + CMS)

| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/api/tools?onlyActive=true` | public | Tools with SEO, contents, FAQs |
| GET | `/api/tools/:id` · `/api/tools/tool_id/:toolId` · `/api/tools/slug/:slug` | public | 404 if missing |
| POST | `/api/tools` | jwt | `insertToolSchema`; 400 duplicate slug |
| PATCH | `/api/tools/:id` | jwt | partial `insertToolSchema` |
| DELETE | `/api/tools/:id` | jwt | 204 (500 if CMS rows reference it) |
| PATCH | `/api/tools/:id/seo` | jwt | upsert `tool_seo` (body not validated) |
| PATCH | `/api/tools/:id/contents` | jwt | upsert `tool_contents` (body not validated) |
| GET/POST | `/api/tools/:id/faqs` | GET public, POST jwt | FAQ list / create |
| PATCH/DELETE | `/api/faqs/:id` | jwt | |
| GET/POST | `/api/tools/:id/internal-links` | GET public, POST jwt | |
| DELETE | `/api/internal-links/:id` | jwt | |
| GET/POST | `/api/redirects` | jwt | |
| PATCH/DELETE | `/api/redirects/:id` | jwt | |
| GET | `/api/seo-settings` | public | |
| PATCH | `/api/seo-settings` | jwt | upsert singleton |

## Email settings

| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/api/email-settings` | admin | Returns the full row **including Brevo key / SMTP password** (needed by the form) |
| POST | `/api/email-settings` | admin | `insertEmailSettingsSchema` |
| POST | `/api/email-settings/test` | admin | `{ testEmail, settings }` sends a real test email |
| GET | `/api/email-logs` | admin | latest 100 |

## Conversion / AI tools (public)

All `POST /api/tools/<x>` conversion routes share a 20 requests/hour/IP limiter and accept
multipart field `file` (≤50 MB, stored in the OS temp dir and deleted after the request).
Response is the converted file as a download (`Content-Disposition: attachment`), or
`{ error, message }` with 400/500.

| Path | Conversion | Backend |
|---|---|---|
| `/api/tools/pdf-to-pptx`, `pdf-to-word`, `word-to-pdf`, `pptx-to-pdf` | Office ↔ PDF | CloudConvert → LibreOffice fallback |
| `/api/tools/remove-pdf-watermark` | heuristic watermark removal | pdf-lib (local) |
| `/api/tools/vsdx-to-jpg` (`format` field), `jpg-to-vsdx` | Visio | CloudConvert |
| `/api/tools/epub-to-pdf`, `pdf-to-epub`, `mobi-to-pdf`, `pdf-to-mobi`, `azw3-to-pdf`, `pdf-to-azw3` | e-books | CloudConvert → LibreOffice fallback |
| `/api/tools/outlook-to-pdf` | .msg/.eml | CloudConvert |
| `/api/tools/tiff-to-jpg` | images | CloudConvert / sharp |
| `/api/tools/image-to-text` | OCR (≤10 MB jpeg/png/gif/webp) | Gemini → `{ text, charCount }` |
| `/api/tools/translate-image` | OCR + translate, `targetLanguage` (≤50 chars) | Gemini → `{ text, translatedText }` |

| Method | Path | Notes |
|---|---|---|
| POST | `/api/tools/turnaround` | `{ service, complexity, fileCount }` → `{ estimatedDays, description, rushAvailable }` |
| POST | `/api/tools/ai-image-generator` | 10/h/IP. `{ prompt (≥10), model: dall-e-3|dall-e-2|stable-diffusion|gemini|free-model, size?, quality?, style?, n? (1–4) }` → `{ imageUrl, ... }` |
| GET | `/api/tools/ai-image-proxy?url=` | Proxies images only from allow-listed AI hosts (Pollinations, OpenAI blob, Replicate, + `AI_IMAGE_PROXY_ALLOWED_HOSTS`); 400 otherwise |
| GET | `/api/ai-generations` | jwt – latest 100 generations |
| GET | `/api/instagram-images?shortcode=` | shortcode or post URL → `{ images[], count, type }`; 404 if nothing found |
| GET | `/api/instagram-image-proxy?url=` | Proxies only `https://*.cdninstagram.com` / `*.fbcdn.net` URLs; 400 otherwise |

## Static

- `GET /uploads/quote-requests/<file>` – public (unguessable names). Served with `nosniff`, a
  sandboxing CSP (except PDFs) and `Content-Disposition: attachment` for non-image types.
