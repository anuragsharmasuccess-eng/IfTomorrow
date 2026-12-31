# IfTomorrow 1.0 architecture

Status: in progress. The released application is 0.8.0, still shipping from
`dist/`. This document describes what 1.0 is being built as, and
[MIGRATION.md](MIGRATION.md) tracks how far it has got.

## The decision everything else follows from

A continuity planner can be built two ways.

**Plaintext in the cloud.** The server reads the data. Multi-device sync, shared
editing, notifications and server-side AI all become easy. In exchange you become
a controller of special-category health data about identifiable people, most of
whom never agreed to anything: a DPIA, processor agreements, a breach process,
data-residency decisions, retention policy and a safeguarding position.

**Zero-knowledge.** The client holds the keys and the server holds ciphertext.
Server-side search, server-side AI and cross-user analytics become impossible. In
exchange, a database copy reveals nothing, and the privacy claims in the root
`README.md` stay true.

1.0 takes the second. The product's reason to exist is that families should not
have to hand their private life to a service in order to plan for the day
somebody cannot be there. A version that pooled care notes on a server would be a
worse version of software that already exists.

**This is reversible only in one direction.** Adding server-side features later
means asking existing users to consent to something they did not sign up for.
Removing them later means breaking features people depend on. Decide once.

## Shape

```
Browser (React + TypeScript)        Cloud                     Maintainer tooling
┌───────────────────────────┐      ┌──────────────────┐      ┌──────────────────┐
│ UI, plan state            │      │ Sync service     │      │ Model tooling    │
│ Key derivation (PBKDF2)   │─────▶│ Node + Fastify   │      │ Python + FastAPI │
│ Seal / open (AES-GCM)     │◀─────│ ciphertext only  │      │ synthetic data   │
│ Conflict detection        │      │                  │      │ no care data     │
│ MiniLM inference (WASM)   │      │ Postgres         │      │                  │
└───────────────────────────┘      │ opaque blobs     │      └──────────────────┘
         keys never leave          └──────────────────┘
```

| Part | Package | Stack |
| --- | --- | --- |
| Shared domain, schema, envelope | `packages/core` | TypeScript, zero dependencies |
| Interface | `apps/web` | React 18, TypeScript, Vite |
| Sync service | `apps/api` | Node 24, Fastify, TypeScript, Postgres |
| Model tooling | `apps/ml` | Python 3.12, FastAPI, pytest |
| Shared ontology | `schema/ontology.json` | Generated from `packages/core` |

## Why the shared domain came first

`packages/core` was built before anything else because it is the
data-compatibility boundary. Every existing plan is an `IfTomorrow-1`, `-2` or
`-3` envelope in browser storage, encrypted with a passphrase that has **no
recovery path**. A 1.0 client that could not read those, or that wrote something
0.8.0 could not read, would strand people mid-migration with no way back.

So the envelope is byte-compatible and proven so by tests that exercise the live
0.8.0 modules: a plan sealed by 1.0 is opened by 0.8.0 and the reverse, for four
plan shapes. The validator is tested differentially against the 0.8.0 validator
across 41 fixtures, asserting both accept and reject the same things. The
constants are compared against the live 0.8.0 ontology rather than a copy.

If 0.8.0 changes, those tests fail. That is the point.

## Cryptography

Unchanged from 0.8.0, deliberately:

- PBKDF2-HMAC-SHA256, **600,000 iterations**, random 16-byte salt per envelope.
- AES-GCM, 256-bit, non-extractable key, fresh random 12-byte IV per encryption.
- Exports derive a separate key with a fresh salt.
- The loader accepts versions 1–3 and rejects anything else *without touching
  stored data*, so a future format can never destroy a current plan.
- A decryption failure reports neither cause. A wrong passphrase and corrupt
  ciphertext are indistinguishable, so a guess cannot be told it was close.

Changing the iteration count, salt length or IV length silently makes existing
plans unopenable. Any change needs a migration written before it ships.

## The zero-knowledge boundary

`apps/api/src/guard.ts` is where the promise is enforced. Every write must be an
object with **exactly** `format`, `salt`, `iv` and `data`: a 16-byte salt, a
12-byte IV, and ciphertext long enough to carry a GCM tag.

It is an **allowlist on key names**, not a denylist of known plaintext fields. A
denylist passes anything it has not heard of, which is precisely how health data
ends up in a database by accident. `migrations/001_init.sql` repeats the same
constraint in SQL, so an unsealed payload is refused by the database even if the
application is bypassed.

What the schema does not contain is as deliberate as what it does: no users
table, no email column, no device registry, no plaintext column. A vault is an
opaque 32-hex identifier, a SHA-256 hash of an access key, a version counter and
an opaque blob.

The access key authorises **storage, not decryption**. Holding it lets you read
and replace ciphertext; it reveals nothing about a plan.

## Concurrency

Writes are compare-and-set on a version counter carried in `If-Match`. A
mismatch returns 409 with the current version. A race between two devices loses
neither write: exactly one wins and the other is told to reconcile.

Merging happens in the client, because **only the client can read**. This is the
direct, unavoidable cost of the zero-knowledge choice, and it is the right cost:
a server that could merge two plans is a server that could read them.

## Conflict detection

Deterministic, in the client, no model involved.

Half-open wall-clock intervals `[start, end)` per committed alias, expanded from
repeat rules, with routines running past midnight carried into the following day.
A routine ending at 08:30 does not clash with one starting at 08:30.

A **second contact is never counted as cover.** They are someone to ask next.
Counting them would report a morning as covered that nobody had agreed to.

Whether one person has been promised to two places at once is arithmetic. A
probabilistic answer to it would be worse than useless to someone deciding
whether tomorrow morning is covered.

## Where the AI runs, and where it does not

| Task | Where | Why |
| --- | --- | --- |
| Semantic search over a plan | Browser, WASM MiniLM | The input is care data |
| Topic suggestion for a routine | Browser, on-device | The input is care data |
| Classifier training | Python, synthetic data only | No real titles involved |
| Evaluation and confusion analysis | Python | Maintainer tooling |
| Model asset digests | Python | Clients verify what they download |

Moving inference to Python would break the privacy claim, add latency and cost,
and buy nothing. The Python service is **not in the path of anyone's care data**,
and that is a property to defend rather than an accident. If an endpoint there
starts accepting real routine titles, the service becomes a processor of health
information and the root `README.md` needs rewriting *before* that ships.

## Honest limits

- **The sync service is unaudited.** It has not had an independent security
  review. Neither has the cryptography, which is unchanged from a prototype that
  says the same thing about itself.
- **Losing the passphrase still loses the plan.** Encrypted backup protects
  against a lost device, not a forgotten passphrase. There is no escrow, and
  adding one would hand the service the ability to read.
- **A handover recipient can still copy, photograph or retain it.** Read-only is
  a UI convention. There is no revocation and there cannot be.
- **The server sees metadata**: vault identifiers, sizes, timestamps and request
  patterns. It cannot read a plan; it can see that one changed.
- **The classifier is weak** — 65% accuracy at 75% coverage on 77 synthetic
  examples, with smoothing tuned on the same folds that figure is measured on.
  Treat it as a ceiling, not a measurement.
- **Embeddings are not batch-invariant.** The quantised model's int8 kernels
  take a different path depending on batch shape, so a vector shifts slightly
  according to what it was embedded alongside — measured at up to 2.6e-2 per
  dimension, which moved one example similarity from 0.639 to 0.651. A clear
  match stays clear, but a result sitting on the 0.28 threshold can fall either
  side of it depending on its position in a list. 0.8.0 batches the same way and
  behaves the same, so this is pinned by a test rather than fixed, and stated in
  the interface.
- **The similarity threshold is uncalibrated.** 0.28 was chosen by trying it,
  not derived. Long notes are truncated to 64 tokens before comparison, so a
  detail at the end of a long answer is not seen at all.
- **No accessibility audit, no clinical review, no safeguarding review.** As
  with 0.8.0.

## Deployment

`infra/docker-compose.yml` runs the whole stack locally. It is **not** a
deployment template: no TLS, no secret manager, no backups, and a development
database password in plain sight.

Before deploying anywhere real: terminate TLS, move the database URL into a
secret manager, enable Postgres backups and test a restore, put the sync service
behind a rate limiter, and decide retention for handovers and abandoned vaults.
Then get a security review, because none of the above substitutes for one.

---

Created by **[Anurag Sharma](https://www.linkedin.com/in/anuragsharmapro/)**
