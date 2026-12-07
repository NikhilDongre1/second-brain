# Second Brain API — Build Plan

## 1. What we are building

A personal knowledge vault plus an API that answers questions about the owner in the first person.

- **Owner side (private, behind login):** chat to teach it facts, upload documents, review and manage the vault.
- **Public side (API only, no UI):** `POST /api/v1/ask` that the owner's portfolio website calls. It answers only from facts marked public.
- **Optional:** an MCP endpoint so other chatbots can use the vault as a tool.

Core idea: **RAG over curated, scored facts.** Facts are saved only if they pass a quality gate, and ranked at read time.

---

## 2. How to work with this plan (read first)

1. Do **one batch at a time**. Never start the next batch in the same prompt.
2. For each batch: ask Claude Code to propose a short plan first, approve it, then implement.
3. After each batch run: typecheck, lint, tests. Fix failures before moving on.
4. Commit after each batch, on a branch per phase (`phase-1-vault`), using conventional commits (`feat:`, `fix:`, `test:`, `docs:`).
5. If a decision is unclear, **ask instead of guessing**. Do not add features that are not in the batch.
6. Keep it simple. If a simpler version works, use it. No clever abstractions.

---

## 3. Default stack

Confirm these before Phase 0. Check current package versions and free-tier limits at build time.

| Area | Choice |
|---|---|
| Framework | Next.js (App Router), TypeScript in strict mode |
| Database | Postgres on Neon or Supabase (free tier). Vercel has no persistent disk, so no local SQLite |
| ORM / migrations | Drizzle |
| Validation | Zod (every request body and every env var) |
| Tests | Vitest |
| Lint / format | ESLint + Prettier |
| Owner session | Password hash in env + signed cookie (`jose`) |
| Rate limiting | Upstash Redis (free tier) |
| LLM | Hosted free-tier model (e.g. Gemini) behind our own provider interface |
| Documents | `unpdf` or `pdf-parse` for PDF, `mammoth` for docx |
| UI styling | Follow `design.md` in the repo root (provided by the owner). It is the single source of truth for styling |

---

## 4. Architecture rules

### Folder structure

```
src/
  app/          Next.js routes and pages only. Thin: validate, call a service, return.
  core/         Business logic. No Next.js imports.
    facts/        types, service, scoring rules
    retrieval/    search and ranking
    ask/          answer generation
    ingestion/    document -> text -> chunks -> candidate facts
  llm/          provider interface, one implementation, prompts (all prompts live here)
  db/           schema, client, repositories (all SQL lives here)
  auth/         owner session, API keys
  lib/          env, errors, logger, rate limiting
tests/
docs/decisions/ short decision records (ADRs)
```

### Layer rule

`route -> service (core) -> repository (db)`

- Routes never touch the database directly.
- Services never import from `app/`.
- Only repositories write SQL.
- Only `llm/` talks to the model provider.

### Code style

- Small files, small functions, descriptive names. A new reader should understand a file in a few minutes.
- Pure functions for scoring and ranking (easy to test).
- No `any`. No hidden global state. No deep inheritance.
- Comments explain **why**, not what.
- One place for config: `src/lib/config.ts` (thresholds, weights, limits).
- Consistent error type; routes return clean JSON errors, never stack traces.

### Scalability (cheap now, useful later)

- Version the API: `/api/v1/...`.
- Retrieval sits behind one function, so embeddings can be added later without touching callers.
- LLM provider sits behind an interface, so models can be swapped.
- Stateless routes (works on serverless).
- Pagination on every list endpoint; indexes on search and filter columns.
- Ingestion is split into small steps so it can move to a background job later.

---

## 5. Data model

**facts**
- `id`, `text`
- `source_type` (`chat` | `document`), `source_ref` (e.g. filename)
- `visibility` (`private` | `public`), default `private`
- `importance` (1-5), `confidence` (0-1)
- `reason` (optional, the "why I chose this" note)
- `status` (`pending` | `active` | `superseded` | `rejected`), `superseded_by` (optional)
- `created_at`, `updated_at`, `last_used_at`, `use_count`
- search column for full-text search (an embedding column can be added later)

**documents**: `id`, `filename`, `status`, `extracted_text`, `created_at`

**api_keys**: `id`, `name`, `key_hash`, `scope`, `created_at`, `last_used_at`, `revoked_at`

### Scoring

- **Write-time gate** (thresholds in config): high importance and confidence becomes `active`, borderline becomes `pending` (review queue), low becomes `rejected`. Duplicates are skipped. A contradicting fact marks the old one `superseded`.
- **Read-time rank:** `score = relevance * w1 + importance * w2 + recency * w3 + usage * w4`. Weights live in config. Show scores in the UI so they can be tuned.

---

## 6. Phases and batches

Each batch has a goal, tasks and a "done when" check.

### Phase 0: Foundation

**Batch 0.1: Project setup**
- Scaffold Next.js with TypeScript strict, ESLint, Prettier, Vitest.
- Create the folder structure from section 4.
- Add `.env.example`, a README skeleton, and a `CLAUDE.md` (see section 9).
- Done when: `lint`, `typecheck`, `test` scripts all run clean.

**Batch 0.2: Config, database, health check**
- Add env validation with Zod (app fails fast on missing variables).
- Connect to Postgres, set up Drizzle and the migration workflow.
- Add `GET /api/v1/health` that checks the DB connection.
- Add a CI workflow running lint, typecheck and tests.
- Done when: health route returns OK locally and CI is green.

### Phase 1: Vault core

**Batch 1.1: Schema and repositories**
- Create the `facts` table and a facts repository (create, get, list with pagination, update, set status).
- Done when: repository integration tests pass.

**Batch 1.2: Fact rules**
- Write pure functions: quality gate (decide active / pending / rejected), duplicate check, supersede logic.
- Thresholds come from config.
- Done when: unit tests cover each decision path.

**Batch 1.3: Fact service**
- Service methods that combine the rules and repository: add candidate fact, approve, reject, change visibility, supersede.
- Done when: service tests pass; no route or LLM involved yet.

### Phase 2: Auth

**Batch 2.1: Owner login**
- Password check against a hash in env, signed httpOnly secure SameSite cookie, logout.
- Rate-limit login attempts.
- A helper `requireOwner()` used by every owner route.
- Done when: owner routes return 401 without a session.

**Batch 2.2: API keys**
- Generate a random key, show it once, store only its hash. Scope `ask`. Revoke support.
- A helper `requireApiKey("ask")` for the public route.
- Done when: tests show a revoked or wrong key is rejected and the key hash is never returned.

### Phase 3: LLM layer

**Batch 3.1: Provider interface**
- Define a small interface (e.g. `generate(prompt) -> text`, and a JSON-output variant). Implement one provider. Add timeout and retry.
- Done when: a mocked provider is used in tests, and one real call works locally.

**Batch 3.2: Prompts**
- Put all prompts in `src/llm/prompts/`: fact extraction (with importance and confidence), and answer generation (first person, only from provided facts, say "that's not in my notes" otherwise).
- Validate model JSON output with Zod; handle bad output gracefully.
- Done when: prompt functions are tested with mocked model responses.

### Phase 4: Remember flow

**Batch 4.1: Remember endpoint**
- `POST /api/v1/remember` (owner only): text in, extract candidate facts, run the gate, save, return what was saved, queued, or rejected.
- Done when: an end-to-end test with a mocked LLM passes.

**Batch 4.2: Review queue**
- Endpoints to list pending facts, approve, reject, edit, and change visibility (owner only).
- Done when: tests cover each action.

### Phase 5: Retrieval and Ask

**Batch 5.1: Retrieval**
- Postgres full-text search plus the pure ranking function. One function: `findRelevantFacts(question, { visibility })`.
- Filtering by `status = active` and visibility happens **in the SQL**.
- Done when: ranking unit tests and a search integration test pass.

**Batch 5.2: Ask service and endpoints**
- Ask service: retrieve top facts, build prompt, call LLM, return answer plus fact ids as sources. Update `use_count` and `last_used_at`.
- `POST /api/v1/chat` (owner, can use all active facts).
- `POST /api/v1/ask` (API key, public facts only).
- **Leak test (must exist):** seed a private fact, call the public ask, assert the private text never appears in the LLM input.
- Done when: leak test and ask tests pass.

### Phase 6: Document ingestion

**Batch 6.1: Text extraction**
- Upload endpoint (owner only) with file type and size limits. Extract text from PDF, docx and txt.
- Done when: sample files extract correctly in tests.

**Batch 6.2: Chunk and extract**
- Split text into chunks, run fact extraction on each chunk, send results through the same gate. Everything from documents lands as `pending` for review.
- Keep each step small enough to fit serverless time limits.
- Done when: a sample resume produces reviewable pending facts.

### Phase 7: Hardening

**Batch 7.1: Public API protections**
- CORS allow-list (portfolio origin from env), per-key and per-IP rate limits, global daily cap, max question length, max history length, max output tokens, friendly 429 message.
- Done when: tests show each limit is enforced.

**Batch 7.2: Logging and errors**
- Structured logs for public questions (hash IPs), no secrets in logs, consistent error responses.
- Done when: a failing request returns a clean error and a useful log line.

### Phase 8: Owner UI (keep it plain)

**Batch 8.1: Pages**
- Login, chat (teach and ask), vault list with scores, review queue, upload, API keys.
- **Before writing any UI code, read `design.md` (repo root) and follow it for all styling:** colors, typography, spacing, components, and layout. Do not invent your own styles or add a UI library unless `design.md` calls for one.
- If `design.md` does not cover something, ask instead of guessing.
- Keep components simple and reusable. Put shared design values (colors, fonts, spacing) in one place, as `design.md` describes, so styles are never hard-coded across files.
- Include loading, empty and error states for every page, styled per `design.md`.
- Done when: the full owner flow works in the browser and the UI matches `design.md`.

### Phase 9: Optional MCP

**Batch 9.1: MCP endpoint**
- Use the official MCP TypeScript SDK. One tool that calls the same public ask service. Protected by the same API key.
- Done when: an MCP client can ask a question and get a public-only answer.

### Phase 10: Ship

**Batch 10.1: Deploy**
- Deploy to Vercel, set env vars, run migrations, seed demo facts.
- Smoke test health, owner login, and public ask against production.

**Batch 10.2: Documentation**
- README: what it is, architecture diagram, setup, env vars, API reference with examples, how to integrate in a portfolio, limits.
- Add 3-5 short decision records in `docs/decisions/` (why Postgres on Vercel, why scored facts, why filtering in SQL).

---

## 7. Senior-engineer checklist (applies to every batch)

**Quality**
- Tests for all rules, services and auth. Mock the LLM in tests.
- A small grounding check set: a few questions where the right answer is "not in my notes", and a few where facts must be cited.
- Strict types, no unused code, no dead files.
- Any UI change is checked against `design.md` before the batch is called done.

**Security**
- Public/private is enforced in the query, never only in the prompt.
- Public LLM has no tools and no write access.
- All secrets in env vars; none in code, logs or client bundles.
- Validate every input with Zod. Hash API keys. Never return hashes.
- Treat uploaded documents as untrusted text. Review step is a security control.

**Operations**
- Migrations are committed and repeatable.
- `.env.example` is always up to date.
- Fail fast on bad config.
- Dependencies: add only when needed, prefer well-maintained ones.

**Process**
- Small commits, clear messages, branch per phase.
- CI must pass before merging.
- Update README and decision records when behavior changes.

**Definition of done for every batch**
1. Does what the batch says, nothing more.
2. Typecheck, lint, tests pass.
3. No secrets or debug code left.
4. Docs updated if needed.
5. Committed.

---

## 8. Do not do

- No multi-user accounts, no application tracker, no vector search in v1, no background worker, no public UI.
- No premature abstractions or generic frameworks.
- No logic in route files.
- No prompts scattered outside `src/llm/prompts/`.
- No styling decisions that go against or outside `design.md`.

---

## 9. Starter files for Claude Code

**`CLAUDE.md` (put in repo root)**

```
# Project rules
- Read PLAN.md. Work on one batch at a time. Propose a short plan before coding.
- Layers: route -> service (core) -> repository (db). SQL only in db/. Model calls only in llm/.
- Keep code simple and readable. Small files, clear names, no `any`, comments explain why.
- Config values (thresholds, weights, limits) live in src/lib/config.ts.
- Public vs private is enforced in SQL queries, never only in prompts.
- Validate all input with Zod. Never log secrets.
- For any UI work, read design.md first and follow it for all styling. Ask if it doesn't cover something.
- Before finishing a batch: run typecheck, lint, tests.
- If something is unclear, ask. Do not add features outside the batch.
```

**First prompt to Claude Code**

```
Read PLAN.md and CLAUDE.md. Confirm the default stack in section 3, and tell me
about anything you would change. Then propose a short plan for Batch 0.1 only.
Do not write code until I approve the plan.
```

---

## Addendum — decisions confirmed at build start

- TypeScript is pinned to `~5.9.3`, not 7.x: `eslint-config-next@16.5.0` declares `typescript >=4.8.4 <6.1.0`.
- Package manager is npm. Node `>=22.12` (local 24). `.nvmrc` is included.
- Database is Neon Postgres with `@neondatabase/serverless` and Drizzle.
- Design source is `design.md` in the repo root. The Apple design skill repo is not installed.
- opencode reads `AGENTS.md`; it is the canonical rules file. `CLAUDE.md` points to it.
- Phase 0 scaffolding is committed on `main`. Branches per phase start at Phase 1 (`phase-1-vault`).
- `gh` is not installed. Use git and the GitHub web UI for the remote and CI status.
- `tech: pdf` preference is `unpdf` over `pdf-parse` (decided in Phase 6).
