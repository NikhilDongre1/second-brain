# Second Brain

A personal knowledge vault with a public, first-person Q&A API.

Status: **Batch 1.3 — fact service.** The facts service applies the rules and repository with explicit outcomes. No auth, LLM, retrieval, or owner UI yet.

## Stack

- Next.js 16 (App Router), React 19, TypeScript strict
- Postgres on Neon, Drizzle ORM
- Zod for input and environment validation
- Vitest for tests, ESLint + Prettier for quality
- Vercel for deployment (Phase 10)

## Getting started

Requires Node `>=22.12` (see `.nvmrc`).

```bash
npm install
```

Copy `.env.example` to `.env` and set the two Neon connection strings:

```powershell
Copy-Item .env.example .env
```

- `DATABASE_URL` — pooled connection string (app runtime).
- `DATABASE_URL_UNPOOLED` — direct connection string (migrations).

The database layer fails fast if `DATABASE_URL` is missing or malformed. Never commit `.env`.

```bash
npm run dev
```

The app runs at `http://localhost:3000`. Health check:

```bash
curl http://localhost:3000/api/v1/health
```

A healthy response is `{"status":"ok","checks":{"database":"ok"}}`; a database failure returns `503` with `{"status":"error","checks":{"database":"down"}}`.

## Database

The `facts` table is defined in `src/db/schema.ts`; its repository lives in `src/db/facts.ts`. Migration workflow:

```bash
npm run db:generate
npm run db:migrate
npm run db:studio
```

Migrations are written to `drizzle/` and are committed. Database integration tests run when `DATABASE_URL` is set and the host resolves; otherwise they skip with a warning.

## Fact rules

Pure rules live in `src/core/facts/rules.ts`; thresholds live in `src/lib/config.ts`. The quality gate maps importance and confidence to active, pending, or rejected. Duplicate checks normalize exact text, and supersede patches are applied explicitly by the caller.

## Fact service

`src/core/facts/service.ts` validates inputs, applies the rules, and coordinates repository writes. It returns explicit outcomes for duplicates and invalid state transitions. Routes and the LLM are not wired yet.

## Scripts

| Script                 | Purpose                                             |
| ---------------------- | --------------------------------------------------- |
| `npm run dev`          | Start the dev server                                |
| `npm run build`        | Production build                                    |
| `npm run start`        | Run the production build                            |
| `npm run lint`         | ESLint                                              |
| `npm run lint:fix`     | ESLint with fixes                                   |
| `npm run typecheck`    | Generate Next.js route types and run `tsc --noEmit` |
| `npm run test`         | Vitest (single run)                                 |
| `npm run test:watch`   | Vitest in watch mode                                |
| `npm run db:generate`  | Generate a Drizzle migration                        |
| `npm run db:migrate`   | Apply Drizzle migrations                            |
| `npm run db:studio`    | Open Drizzle Studio                                 |
| `npm run format`       | Prettier write                                      |
| `npm run format:check` | Prettier check                                      |

## Structure

```
src/
  app/          Next.js routes and pages only
  core/         Business logic (facts, retrieval, ask, ingestion)
  llm/          Provider interface, implementation, prompts
  db/           Schema, client, repositories
  auth/         Owner session and API keys
  lib/          Config, errors, logging, rate limiting
tests/          Unit and integration tests
docs/decisions/ Decision records
```

## Design

All owner UI must follow `design.md` in the repo root. Read it before any UI work. Do not add a UI library or Tailwind unless `design.md` calls for it. If it does not cover something, ask before inventing styles.

## Documentation

- `PLAN.md` — phase-by-phase build plan.
- `AGENTS.md` — project rules (canonical for opencode).
- `CLAUDE.md` — pointer to the plan and rules.
- `design.md` — design system and styling source of truth.
