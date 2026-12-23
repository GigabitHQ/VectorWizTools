# Development

## Setup

```bash
npm ci
cp .env.example .env   # point DATABASE_URL at a LOCAL/dev Postgres, never production
npm run dev
```

Node 20+ (Dockerfile uses Node 22 LTS). The dev server listens on `127.0.0.1:5000`.

## Workflow

- Default branch: `dev`. Create a feature branch, open a PR to `dev`, never push to `dev` directly
  or force-push.
- Conventional commits (`feat:`, `fix:`, `fix(security):`, `docs:`, `test:`, `chore:`).
- Before a PR: `npm run check`, `npm test`, `npm run build` must pass.

## Coding standards

- TypeScript strict. Shared types/schemas in `shared/schema.ts`; derive request validation from
  the Drizzle insert schemas with zod.
- Server: keep handlers thin; DB access only via `server/storage.ts`. Put pure, testable logic in
  small modules (see `server/security.ts`).
- Never interpolate user input into shell commands (use `execFile` with args), SQL (use Drizzle),
  HTML (use `escapeHtml`) or headers (use `contentDisposition`).
- Any endpoint that fetches a user-supplied URL must use an allow-list.
- Return generic messages for 5xx; never log secrets, tokens or full request bodies with PII.
- Naming: React components PascalCase, tool pages kebab-case files under `client/src/pages/tools/`,
  API paths kebab-case under `/api`.

## Dependencies

- Use `npm` with the committed `package-lock.json` (`npm ci` in CI/Docker).
- `npm audit fix` without `--force`; major upgrades in their own PR with build + tests.
- Remove dependencies only after grepping for imports.

## Testing

- Runner: Node's built-in `node:test` executed through `tsx` (`npm test`). Tests live in
  `server/__tests__/*.test.ts`.
- Tests must not touch a real database or call paid APIs. Set dummy env values inside the test
  (e.g. `process.env.JWT_SECRET = "test-..."`).
- Add tests for every new security helper, auth rule and request validator.

## Database changes

Edit `shared/schema.ts`, then apply to a **local** database with `npm run db:push`. Production
schema changes need owner review (see docs/DATABASE.md about the missing migration SQL).
