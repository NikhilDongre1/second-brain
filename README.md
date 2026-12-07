# Second Brain

A personal knowledge vault with a public, first-person Q&A API.

Status: **Batch 0.1 — project foundation.** No database, auth, LLM, or owner UI yet.

## Stack

- Next.js 16 (App Router), React 19, TypeScript strict
- Postgres on Neon, Drizzle ORM (Phase 0.2+)
- Zod for validation
- Vitest for tests, ESLint + Prettier for quality
- Vercel for deployment (Phase 10)

## Getting started

Requires Node `>=22.12` (see `.nvmrc`).

```bash
npm install
```

Copy `.env.example` to `.env` and fill in values as batches need them:

```powershell
Copy-Item .env.example .env
```

```bash
npm run dev
```

The app runs at `http://localhost:3000`.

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
