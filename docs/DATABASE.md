# Database

PostgreSQL, accessed through Drizzle ORM. Schema source of truth: `shared/schema.ts`.
Connection: `server/db.ts` (Neon serverless driver when `DATABASE_URL` contains `neon.tech`,
otherwise a `pg.Pool`). Pools use driver defaults (no explicit max/timeout).

## Tables

| Table | Purpose | Key constraints |
|---|---|---|
| `users` | Admin CMS users (roles: admin, seo, writer) | `username` unique, `email` unique, bcrypt `password` |
| `quote_requests` | Public quote form submissions (PII: name, email, project details) | — |
| `ai_image_generations` | Log of AI image generations (prompt, model, provider, cost) | — |
| `tools` | Tool catalogue | `tool_id` unique, `slug` unique |
| `tool_seo` | Per-tool SEO metadata | FK `tool_id → tools.id` |
| `tool_contents` | Per-tool page content | FK `tool_id → tools.id` |
| `tool_faqs` | Per-tool FAQs | FK `tool_id → tools.id` |
| `tool_internal_links` | Related-tool links | FK `tool_id`, `related_tool_id → tools.id` |
| `pages` | CMS pages (no API routes use it yet) | `slug` unique |
| `blogs` | Blog posts (no API routes use it yet) | `slug` unique, FK `author_id → users.id` |
| `redirects` | SEO redirects managed in admin | `old_url` unique |
| `seo_settings` | Singleton site/landing SEO settings | — |
| `email_settings` | Singleton email provider config (**stores Brevo API key and SMTP password in plain text**) | — |
| `email_logs` | Sent/failed email log | — |

```mermaid
erDiagram
  users ||--o{ blogs : authors
  tools ||--o| tool_seo : has
  tools ||--o| tool_contents : has
  tools ||--o{ tool_faqs : has
  tools ||--o{ tool_internal_links : from
  tools ||--o{ tool_internal_links : to
  users { uuid id PK text username UK text password text role text email UK }
  tools { uuid id PK varchar tool_id UK varchar slug UK text status int index_name }
  tool_seo { uuid id PK uuid tool_id FK text meta_title }
  tool_contents { uuid id PK uuid tool_id FK text h1_title }
  tool_faqs { uuid id PK uuid tool_id FK text question int sort_order }
  tool_internal_links { uuid id PK uuid tool_id FK uuid related_tool_id FK }
  blogs { uuid id PK text slug UK uuid author_id FK }
  quote_requests { uuid id PK text email text status timestamp created_at }
  ai_image_generations { uuid id PK text prompt varchar model }
  redirects { uuid id PK text old_url UK text new_url }
  pages { uuid id PK text slug UK }
  seo_settings { uuid id PK }
  email_settings { uuid id PK text sender_email }
  email_logs { uuid id PK text recipient text status }
```

## Indexes

Only primary keys and the unique constraints above. There are no secondary indexes on the
`tool_id` foreign-key columns of `tool_seo`, `tool_contents`, `tool_faqs`, `tool_internal_links`,
nor on `quote_requests.created_at` / `email_logs.created_at` (used for ordering). Data volumes are
small today; add indexes when they grow (see docs/STATUS.md).

FKs have no `ON DELETE` action, so deleting a tool that has SEO/content/FAQ rows fails with an FK
error (`DELETE /api/tools/:id` returns 500).

## Migrations

- Workflow in practice: `npm run db:push` (drizzle-kit push) applies `shared/schema.ts` directly.
- `migrations/meta/_journal.json` references `0000_nasty_enchantress.sql`, but that SQL file is
  **not in the repository** – the migration history is incomplete and cannot be replayed.
- `scripts/fix-*.ts` / `check-*.ts` are historical one-off scripts that ALTER/inspect production
  tables. Do not run them without review.
- Recommended: generate a baseline migration with `drizzle-kit generate` against a copy of
  production and switch to `drizzle-kit migrate` (owner decision).

## Access policies

No row-level security; the app connects with a single DB role. All writes go through
authenticated admin routes except quote submissions and AI-generation logging (public).

## Query patterns

- `getTools()` performs 1 + 3×N queries (SEO, contents, FAQs per tool) – N+1 on the public tool
  listing (`GET /api/tools`).
- List endpoints for quotes, AI generations and email logs are capped at 100 rows; users and
  redirects are unbounded (small tables).
