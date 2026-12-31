# Migrating from 0.8.0 to 1.0

The released application is **0.8.0**, the zero-dependency app in `dist/`. It
still ships, still passes its own pipeline, and is still what users run. 1.0 is
being built alongside it under `packages/` and `apps/`, and cuts over screen by
screen.

Nothing in this migration asks a user to re-enter a plan.

## Why incrementally

A clean rewrite would be faster to write and worse to live through. Existing
plans sit in browser storage, encrypted with a passphrase that has no recovery
path. Between a rewrite shipping and every user migrating, there is a window
where a plan written by one version cannot be opened by the other — and the
affected person has no way to recover it.

So `dist/` keeps working until 1.0 covers what it covers, and the two editions
read the same envelope throughout.

## Done

| Step | Evidence |
| --- | --- |
| Typed domain and schema | `packages/core/src/schema.ts` |
| Byte-compatible envelope | Cross-implementation tests against live 0.8.0 modules |
| Validator ported | Differential tests over 41 fixtures, both directions |
| Cross-language ontology | `schema/ontology.json`, generated, drift-guarded in CI |
| Zero-knowledge sync service | `apps/api`, 22 tests |
| React interface, reading existing plans | `apps/web`, 19 tests |
| Conflict detection ported | `apps/web/src/lib/conflicts.ts` |
| Python model tooling | `apps/ml`, 30 tests |
| Handover builder | `packages/core/src/handover.ts`, 31 tests |
| Writing and editing answers | `packages/core/src/edit.ts`, 44 tests |
| Creating a plan from scratch | `apps/web/src/components/NewPlanForm.tsx` |
| Planner editing: routines, trips, check-ins | `packages/core/src/planner.ts`, 43 tests |
| On-device AI: tokenizer, worker, semantic search | `apps/web/src/lib/semantic.ts`, 29 tests including real inference |
| Containers and CI | `infra/`, `.github/workflows/stack.yml` |

**363 tests across the two editions**: 45 in 0.8.0, 195 in the shared domain, 22
in the sync service, 71 in the interface, 30 in the model tooling.

## Not done

The 1.0 interface now **creates, reads, edits and hands over** a plan: start one
from scratch, unlock an existing one, write and clear answers a question at a
time, add and remove profiles, add and change routines, record who has agreed to
cover them, save a trip and a check-in, see today's conflicts, build a selective
encrypted handover, ask the plan a question with the on-device model, back up
and restore.

Still to port from `dist/`, roughly in dependency order:

1. **Rehearsals** — the five situations and the follow-up checklist.
2. **Support map** — the dependency diagram and its grouping.
3. **Scenarios** — absence, holiday and legacy simulation.
4. **Finance** — recurring commitments and missing cover.
5. **Demo content** — the three guided journeys.

Topic suggestion is wired but not yet offered in the routine form: `suggestArea`
exists and is tested, and the form still asks for the area directly.

Until all of that lands, 1.0 is a preview and 0.8.0 is the product. The
`README.md` says so, and the 1.0 interface says so on screen.

## Rules for the rest of the port

1. **Never write what 0.8.0 cannot read**, until 0.8.0 is retired. The
   differential tests in `packages/core/test` are the gate. If a new field is
   needed, it goes in an envelope version with a migration, not quietly into
   version 3.
2. **Port the tests with the code.** Every ported module arrives with coverage
   equivalent to the 0.8.0 tests it replaces, not after.
3. **Keep `dist/` green.** `Check IfTomorrow` and `Publish IfTomorrow` must stay
   independent of the 1.0 pipeline. A broken 1.0 must never block a fix to the
   app people are running.
4. **Fail closed.** Handovers and storage are reconstructed from an allowlist,
   never filtered. A field nobody thought about must be dropped, not carried.
5. **No server-side plaintext.** Covered in
   [ARCHITECTURE-1.0.md](ARCHITECTURE-1.0.md); it is the one decision not open
   for convenience.

## For users, when 1.0 ships

Nothing to do, and nothing to re-enter:

- A plan in browser storage opens in 1.0 at the same origin. Same key, same
  passphrase.
- An exported `.ift` file opens in either edition.
- Encrypted backup is **opt-in**. The app works entirely without it, and nothing
  is uploaded until you ask.
- Losing the passphrase still loses the plan. Backup protects against a lost
  device, not a forgotten passphrase.

**Before the cutover:** export a full backup from 0.8.0 and test restoring it.
Not because the migration is expected to fail, but because a plan with no
recovery path is exactly the thing you verify rather than trust.

## For maintainers: running both

```sh
# 0.8.0, the released app
npm ci --ignore-scripts && npm test
python3 -m http.server 8090 --bind 127.0.0.1 --directory dist

# 1.0 shared domain (build this first; the others link to it)
cd packages/core && npm ci --ignore-scripts && npm test

# 1.0 sync service and interface
cd apps/api && npm ci --ignore-scripts && npm test
cd apps/web && npm ci --ignore-scripts && npm test && npm run dev

# 1.0 model tooling
cd apps/ml && python3 -m venv .venv && ./.venv/bin/pip install -e ".[dev]"
./.venv/bin/python -m pytest -q

# Everything in containers
docker compose -f infra/docker-compose.yml up --build
```

`npm run test:all` at the repository root runs the JavaScript and TypeScript
suites in sequence.

If you change the ontology, re-export it or CI will fail:

```sh
cd packages/core && npm run export:schema
```

---

Created by **[Anurag Sharma](https://www.linkedin.com/in/anuragsharmapro/)**
