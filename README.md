# VectorWiz Tools

Free online image and PDF tools for [vectorwiz.com](https://vectorwiz.com) (usually served at
`vectorwiz.com/tools`), plus a small admin CMS for tool SEO content, quote requests and email settings.

## Features

- ~100 tool pages (image resize/compress/convert, background removal, PDF merge/split/convert,
  e-book conversion, OCR, AI image generation, Instagram image download, ...). Most tools run
  entirely in the browser; a subset call the Express API (CloudConvert, Gemini, OpenAI, Stability,
  Replicate, Pollinations).
- Public quote-request form (also embeddable via `/embed/quote-form`) with file uploads, Brevo/SMTP
  email notifications and live admin notifications over Socket.IO.
- Admin area (`/admin/*`, JWT login): tool management, SEO/FAQ/internal-link content, redirects,
  quote requests, email settings and logs, user management.

## Stack

React 18 + Vite + Mantine/shadcn UI (client) · Express 4 + Socket.IO (server) · PostgreSQL via
Drizzle ORM (Neon serverless or node-postgres) · TypeScript throughout.

## Quick start

```bash
cp .env.example .env        # fill DATABASE_URL, JWT_SECRET, CLOUDCONVERT_API_KEY at minimum
npm ci
npm run dev                 # http://127.0.0.1:5000 (or BASE_PATH, e.g. /tools)
```

Use a local/dev database. Never point a dev machine at the production `DATABASE_URL`.

## Scripts

| Script | What it does |
|---|---|
| `npm run dev` | Express + Vite middleware dev server (port 5000) |
| `npm run build` | Vite client build to `dist/public` + esbuild server bundle to `dist/index.js` |
| `npm start` | Production server (`NODE_ENV=production node dist/index.js`) |
| `npm run check` | TypeScript typecheck (`tsc`) |
| `npm test` | Unit tests (`node:test` via `tsx`, no DB or network) |
| `npm run db:push` | Push Drizzle schema to `DATABASE_URL` (**writes to the DB**) |
| `npm run db:seed` | Seed tools and (optionally) users (**writes to the DB**) |

## Documentation

- [AGENTS.md](AGENTS.md) – context and rules for coding agents
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) – structure and data flow
- [docs/DATABASE.md](docs/DATABASE.md) – schema and migrations
- [docs/API.md](docs/API.md) – HTTP endpoints
- [docs/SECURITY.md](docs/SECURITY.md) – security model and known gaps
- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) – Docker / Dokploy
- [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) – conventions and workflow
- [docs/STATUS.md](docs/STATUS.md) – current status, fixed vs remaining issues

Older notes: `replit.md` (partly stale, describes the wider VectorWiz portal), `ALL_TOOLS_INVENTORY.md`,
`AI_IMAGE_GENERATOR_SETUP.md`, `client/MANTINE_*.md`.
