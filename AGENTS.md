# AGENTS.md — VectorWiz Tools

Canonical context for coding agents working in this repository.

## Purpose

Public image/PDF tool site for vectorwiz.com (served at `/tools`) with an admin CMS for tool SEO
content, quote requests, redirects, email settings and users. Sibling repos (separate apps):
`VectorWizAI`, `VectorWizPortal`, `vectorwiz.com`.

## Stack

- Client: React 18, Vite 5, Wouter, TanStack Query, Mantine 8 + shadcn/Radix UI, Tailwind.
- Server: Express 4 (single process also serves the built SPA), Socket.IO (admin notifications),
  multer uploads, express-rate-limit, JWT (jsonwebtoken) + bcryptjs.
- DB: PostgreSQL via Drizzle ORM (`server/db.ts` picks Neon serverless if the URL contains
  `neon.tech`, else node-postgres). Schema in `shared/schema.ts`.
- External APIs: CloudConvert, Brevo (email) / SMTP, OpenAI, Gemini, Stability, Replicate,
  Pollinations, third-party Instagram scrapers.

## Commands

| Task | Command |
|---|---|
| Install | `npm ci` |
| Dev | `npm run dev` (port 5000, needs `.env`) |
| Typecheck | `npm run check` (or `npx tsc --noEmit`) |
| Tests | `npm test` (node:test + tsx, pure unit tests, no DB/network) |
| Build | `npm run build` |
| Start | `npm start` |

There is no linter configured. Run every check before committing: `npm run check && npm test && npm run build`.

## Folder map

```
client/            React SPA (Vite root). src/pages/tools/* = one page per tool,
                   src/pages/* admin pages, src/components/ui = shadcn primitives
server/index.ts    Boot: env validation, middleware, BASE_PATH handling, listen
server/routes.ts   Route registration (tools, CMS, email settings, health, uploads)
server/controllers auth, quote, ai, instagram, upload (multer) controllers
server/*.ts        storage (Drizzle data access), emailService, aiImageService,
                   pdfToolsController, cloudConvertController, security (pure helpers)
server/__tests__   Unit tests
shared/schema.ts   Drizzle tables + zod insert schemas (shared by client and server)
migrations/        drizzle-kit metadata only (SQL file missing; schema is managed with db:push)
scripts/           One-off DB fix scripts (write to the DB — do not run casually)
docs/              Architecture, database, API, security, deployment, status, development
```

## Conventions

- TypeScript strict; path aliases `@/` (client/src), `@shared/` (shared), `@assets/` (assets).
- Validate request bodies with zod (see `shared/schema.ts` insert schemas).
- Admin routes use `protect` (JWT from `Authorization: Bearer` or `token` cookie); admin-only
  routes add `restrictTo("admin")` or an inline role check.
- URL fetching on behalf of users must go through allow-lists in `server/security.ts`.
- Never build shell commands from strings; use `execFile` with an argument array.
- Return generic error messages on 5xx; log details server-side without secrets.

## Docs

README.md · docs/ARCHITECTURE.md · docs/DATABASE.md · docs/API.md · docs/SECURITY.md ·
docs/DEPLOYMENT.md · docs/DEVELOPMENT.md · docs/STATUS.md

## Rules for agents

1. Never run `db:push`, `db:push:force`, `db:seed`, `db:setup` or anything in `scripts/` against a
   real database. Local `.env` files may contain production credentials.
2. Never print, log or commit secrets. `.env` is git-ignored; document new variables in
   `.env.example` with placeholder values only.
3. Do not call paid third-party APIs (CloudConvert, OpenAI, Gemini, Stability, Replicate, Brevo)
   from tests; tests must be pure or mocked.
4. Work on a feature branch and open a PR against `dev` (the default branch). Never push to `dev`
   directly or force-push. Conventional commit messages.
5. Preserve behaviour; record risky changes or product decisions in docs/STATUS.md instead.

## Current status (2026-12-23)

`npm ci`, typecheck, 25 unit tests and the build pass on the audit branch (on `dev`, `npm ci` failed
because the lockfile was out of sync, and `tsc` had 3 errors). The Dec 2026 audit fixed an
unauthenticated command-injection/SSRF in the Instagram image proxy, SSRF in the AI image proxy,
stored XSS via CMS HTML and quote uploads, HTML injection in emails, CSRF-prone cookie settings,
default seed credentials and a hard-coded JWT fallback secret; added a health endpoint, Dockerfile
and unit tests. See docs/STATUS.md for the remaining items (role permissions and per-field
validation on CMS routes, N+1 tool listing, missing migration SQL, plain-text email credentials,
SMTP TLS verification disabled, ephemeral uploads storage, npm audit findings).
