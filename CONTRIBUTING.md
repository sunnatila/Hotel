# Contributing to HotelOS

Thanks for considering a contribution — bug reports, feature ideas, and
merge requests are all welcome. This guide covers the workflow that
keeps the project tidy.

---

## 1. Set up your dev environment

For Docker setup, see [README.md → Get Started](README.md#-get-started-in-60-seconds).
For native (non-Docker) setup, see [INSTALL.md](INSTALL.md).

Before your first commit, install the local pre-commit hooks so your
work clears the same lint gates CI runs:

```bash
pip install pre-commit
pre-commit install
pre-commit run --all-files       # one-time bulk check
```

---

## 2. Branching strategy — GitLab Flow

HotelOS uses a simplified **GitLab Flow**:

- `main` is always deployable and is protected — no direct pushes.
- Feature work happens on **short-lived branches** off `main`:
  - `feat/<short-name>` — new feature
  - `fix/<short-name>` — bug fix
  - `chore/<short-name>` — refactor, build, deps, docs
  - `hotfix/<short-name>` — urgent production fix (branched off the most recent tag)
- Merge requests target `main` and are squash-merged after CI passes and one approving review.
- Releases are cut as annotated git tags (`vMAJOR.MINOR.PATCH`); the tag triggers the `deploy-production` job.

```mermaid
gitGraph
    commit id: "v1.0.0" tag: "v1.0.0"
    branch feat/order-discounts
    commit id: "add discount API"
    commit id: "wire UI"
    checkout main
    merge feat/order-discounts
    commit id: "v1.1.0" tag: "v1.1.0"
```

---

## 3. Coding style

### Python (`backend/`)

- Formatter: **black** (line length 88, default).
- Linter: **ruff** with the rules from `backend/ruff.toml`.
- Type checker: **mypy** in strict-ish mode (`--ignore-missing-imports` for vendor packages).
- Imports: absolute (`from hotelos_shared.events import ...`), never `from ..utils import x`.
- Async first — every IO call goes through `asyncio` / SQLAlchemy 2 async / `httpx.AsyncClient` / `aio-pika`.

Run locally:

```bash
ruff check backend/
black --check backend/
mypy backend/
```

### TypeScript (`frontend/`, `frontend-guest/`)

- Formatter: **prettier** with the repo's `.prettierrc` (2-space indent, single quotes, trailing commas).
- Linter: **eslint** with the recommended TypeScript + React Hooks rule set.
- `tsc --noEmit` must pass — no `any`, no `@ts-ignore` without a `// why:` comment.
- React: function components only, hooks (no class components). State via Zustand (`stores/`) and TanStack Query (`api/`). No inline styles unless dynamic.

Run locally:

```bash
cd frontend && npm run lint && npx tsc --noEmit
cd ../frontend-guest && npm run lint && npx tsc --noEmit
```

---

## 4. Commit messages — Conventional Commits

Each commit follows
[Conventional Commits](https://www.conventionalcommits.org/):

```
<type>(<scope>): <imperative summary>

<optional body — what and why, not how>

<optional footer — BREAKING CHANGE, Closes #123>
```

**Types:** `feat`, `fix`, `chore`, `refactor`, `docs`, `test`, `ci`, `perf`, `style`.

**Scope:** the service or area touched — `reception`, `frontend`, `frontend-guest`, `infra`, `auth`, etc. Optional but useful.

**Examples:**

```
feat(reception): add discount field to check-out invoice
fix(ws_gateway): close stale connections on Redis disconnect
docs(architecture): document order lifecycle event flow
chore(deps): bump fastapi 0.111 → 0.115
ci: split test job by service via parallel matrix
```

> Squash-merging an MR collapses everything to one Conventional Commit
> on `main`, so individual WIP commits on the branch can be messy —
> only the squashed message is permanent.

---

## 5. Merge request checklist

Every MR opens with the template at
[`.gitlab/merge_request_templates/Default.md`](.gitlab/merge_request_templates/Default.md).
Before requesting review:

- [ ] Code follows style (`ruff`, `black`, `prettier`, `eslint` all clean)
- [ ] Unit tests added or updated; **all of them pass** locally (`pytest backend/<service>` / `npm test`)
- [ ] E2E scenarios still pass: `docker compose up -d --wait && pytest backend/e2e`
- [ ] No stray `console.log` / `print()` / `debugger` — use the structured logger or a toast
- [ ] No `TODO`/`FIXME` without a linked issue number
- [ ] Alembic migration added if a model changed; the migration is **idempotent** (re-running upgrade is a no-op)
- [ ] New env vars listed in `.env.example` with sensible defaults
- [ ] Docs updated (`README.md`, `ARCHITECTURE.md`, or `docs/`) if behavior changed
- [ ] The MR description explains **what** changed and **why** — screenshots/GIFs for UI work

CI runs lint → test (per-service matrix) → e2e on every MR.
Builds + deploys only run on `main` and tags.

---

## 6. Reporting bugs and proposing features

- **Bug?** Open an issue using the [Bug template](.gitlab/issue_templates/Bug.md).
  Include reproduction steps, expected vs actual, and `docker compose logs <service>` excerpts.
- **Feature?** Use the [Feature template](.gitlab/issue_templates/Feature.md).
  Sketch the user story, sketch the API or UI, and call out non-goals.

---

## 7. Code of conduct

Be kind, assume good intent, and review the code, not the author.
Discussions stay in the MR / issue thread — no private side channels
for project decisions.

Thanks again for contributing 🛎.
