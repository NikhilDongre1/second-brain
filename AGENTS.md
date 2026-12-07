# Project rules

- Read `PLAN.md`. Work on one batch at a time. Propose a short plan before coding. Do not add features outside the batch.
- Layers: `route -> service (core) -> repository (db)`. Routes only validate, call a service, and return. Services never import from `app/`. SQL lives only in `src/db`. Model calls live only in `src/llm`.
- Keep code simple and readable. Small files, clear names, strict types, no `any`, no hidden global state. Comments explain why, not what.
- Config values (thresholds, weights, limits) live in `src/lib/config.ts`.
- Public vs private is enforced in SQL queries, never only in prompts.
- Validate all input with Zod. Hash API keys. Never log or return secrets or hashes.
- All prompts live in `src/llm/prompts/`.
- For any UI work, read `design.md` first. It is the single source of truth for color, type, spacing, components, and layout. Do not add a UI library or Tailwind unless `design.md` calls for it. Put shared design values in one place; never hard-code them across files. If `design.md` does not cover something, ask before guessing.
- Before finishing a batch: run `npm run typecheck`, `npm run lint`, and `npm run test`. Fix failures.
- If something is unclear, ask. Do not guess.

## Commands

- `npm run dev` — start the dev server.
- `npm run build` — production build.
- `npm run typecheck` — generate route types and run `tsc --noEmit`.
- `npm run lint` / `npm run lint:fix`.
- `npm run test` / `npm run test:watch`.
- `npm run format` / `npm run format:check`.

## Repo notes

- This file is canonical for opencode. `CLAUDE.md` points here.
- Phase 0 is committed on `main`; use a branch per phase starting at Phase 1.
- Never commit `.env` files or secrets. `.env.example` must stay current.
