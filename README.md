<div align="center">

<img src="dist/sun.svg" width="88" alt="">

# IfTomorrow

### See today's commitments, plan time away, and practise handovers together.

*A free, local-first continuity planner for families, carers and small teams — so that if tomorrow changes, the people who step in already know what matters.*

[![Check IfTomorrow](https://github.com/anuragsharmasuccess-eng/IfTomorrow/actions/workflows/test.yml/badge.svg)](https://github.com/anuragsharmasuccess-eng/IfTomorrow/actions/workflows/test.yml)
[![Check IfTomorrow 1.0](https://github.com/anuragsharmasuccess-eng/IfTomorrow/actions/workflows/stack.yml/badge.svg)](https://github.com/anuragsharmasuccess-eng/IfTomorrow/actions/workflows/stack.yml)
[![Licence: MIT](https://img.shields.io/badge/Licence-MIT-1f6feb.svg)](LICENSE)
[![Version](https://img.shields.io/badge/version-0.8.0-141637.svg)](CHANGELOG.md)
[![Tests](https://img.shields.io/badge/tests-363%20passing-3fb950.svg)](#run-the-tests)
[![No backend](https://img.shields.io/badge/data-stays%20in%20your%20browser-8957e5.svg)](#privacy-and-limitations)
[![Free to use](https://img.shields.io/badge/free-no%20account%2C%20no%20API%20key-0a7d7d.svg)](#use-it)

<br>

### Created by Anurag Sharma

**Concept creator · Product designer · Author of all original code**

[![Connect on LinkedIn](https://img.shields.io/badge/Anurag%20Sharma-Connect%20on%20LinkedIn-0A66C2?logo=linkedin&logoColor=white&style=for-the-badge)](https://www.linkedin.com/in/anuragsharmapro/)

<sub>linkedin.com/in/anuragsharmapro</sub>

</div>

<img src="dist/valley.svg" width="100%" alt="Two people on a path towards a house at sunrise">

---

## The problem

When a carer has to leave at short notice, the person who steps in often knows the appointment times but misses what matters at the kitchen table.

Maya might want breakfast on two plates. A quiet room might help more than another question. Milo's walk starts fifteen minutes after breakfast ends — except breakfast takes thirty minutes, and both were promised to Jo.

Those details usually live in one person's head. IfTomorrow gets them out of there, in the person's own words, without handing a family's private life to a cloud service.

## What IfTomorrow does

| | |
| --- | --- |
| 🧭 **Care circle** | One encrypted circle holds the main profile plus up to 24 more, each typed as a person, pet, team or household. Profile type decides which questions appear — 12 instruction topics for a person, 8 for a pet, 5 each for a team or household. |
| 📅 **Daily planner** | Recurring routines with times, durations, owners and backups. Conflict detection is deterministic: overlapping wall-clock intervals are compared per alias, and adjacent dates are inspected for overnight clashes. |
| 🕸️ **Support map** | A filterable dependency diagram showing which commitments rest on which helper — and how much of the week rests on you. |
| 🔮 **Absence planning** | Simulate tomorrow, seven days or thirty days. Model a holiday with a delayed return, or preparations for a death. Compare what each decision actually recovers. |
| 🎭 **Rehearsals** | Five situations a replacement carer answers aloud before revealing each note. Gaps go to a temporary checklist to discuss while everyone is still available. |
| 🤝 **Handovers** | Build a read-only copy of one profile's selected answers and routines. Export it as an encrypted `.ift` file, or print a plain-language version. |
| 🔐 **Private AI** | A quantised MiniLM encoder runs on-device for semantic search and optional topic suggestions. No API key, no cloud inference, no generative model. |
| 💷 **Finance** | Recurring payment commitments and missing cover, tracked in pounds. |

## Use it

IfTomorrow is free and open source under the MIT licence. **Anyone can use it.** There is no account, no sign-up, no API key, no subscription and no server to trust — the whole product is a static website that runs in your browser and keeps your plan encrypted on your own device.

There are three ways to start.

### Option A — run it straight from GitHub, with nothing installed

Click **Code → Codespaces → Create codespace on main**. The repository ships a dev container that installs the dependencies, starts the static server and forwards port 8090, so the app opens in a browser preview on its own. Nothing is installed on your machine and the forwarded port stays private to your account.

> A codespace is a disposable machine. Treat anything you enter there as throwaway, and keep real plans on a device you control.

### Option B — open the published site

Once it is published (see [Publish your own copy](#publish-your-own-copy)), open the site, choose **Explore a demo**, and use fictional information. Each browser keeps its own encrypted plan; there is no shared database.

### Option C — run it on your own computer

No build step, no install, no API key. You need Python 3 and a modern browser with Web Crypto, local storage, same-origin module workers and WebAssembly.

```sh
git clone https://github.com/anuragsharmasuccess-eng/IfTomorrow.git
cd IfTomorrow
python3 -m http.server 8090 --bind 127.0.0.1 --directory dist
```

Open <http://127.0.0.1:8090>. On Windows substitute `py` for `python3`. Stop with <kbd>Ctrl</kbd>+<kbd>C</kbd>.

Always return to the same browser, address and port — your plan is bound to that origin. Opening the HTML as a `file://` document is unsupported. For a phone, host the `dist` folder on a trusted HTTPS origin.

### Why you cannot just open the files on github.com

IfTomorrow needs a real web server. GitHub's file viewer and `raw.githubusercontent.com` both send source files as `text/plain` with `X-Content-Type-Options: nosniff`, so the browser refuses to execute the ES modules and will not compile the WebAssembly. The app's content security policy also requires every asset, including the module worker, to be same-origin. Public CDN mirrors of the repository are not an option either — the quantised model is 21.9 MiB, over the usual per-file limit.

So use a codespace, GitHub Pages, or a local server. All three are above.

## Try it in three minutes

1. Choose **Explore a demo → Explore the dashboard**. Everything in the demo is fictional and edits disappear on exit.
2. Look at **Dashboard**. Breakfast runs 08:00–08:30 and Milo's walk starts at 08:15 — both assigned to Jo. Both need attention.
3. Open **More → Holiday** and read **Largest potential gain**. Reassigning one recurring task resolves both clashes on each of seven days.
4. Enter Jo in **Unavailable backups**, run the scenario, and see which evening calls also lose cover. Clear the field and rerun to compare.
5. Open **Dashboard → Describe my day → Try example → Suggest tasks** to watch the on-device model propose a category and start time. Nothing saves without your action.

Then read the [care circle walkthrough](docs/CARE-CIRCLE.md) and the [planner guide](docs/PLANNER.md).

## Your first real plan

Choose **Start my resilience plan**, enter two aliases, and add one routine or skip it. Review the details and protect the plan with a passphrase of at least 12 characters.

Nothing is written until the final step. Returning to the same browser shows **Open my plan**.

> [!WARNING]
> **Store the passphrase safely. There is no reset and no server-side recovery.**

## Publish your own copy

The repository ships a manual **Publish IfTomorrow** workflow that runs the tests, verifies the site contents and deploys only `dist` to GitHub Pages. Publication is deliberately manual — it never fires automatically on push.

1. **Fork or clone** this repository. GitHub Pages on the Free plan requires the repository to be **public**.
2. Open **Settings → Pages**. Under **Build and deployment**, set **Source** to **GitHub Actions**.
3. Open **Actions → Publish IfTomorrow → Run workflow**, select `main`, and confirm **Run workflow**.
4. When both jobs pass, follow the environment link. For a repository named `IfTomorrow` the default address is `https://YOUR-USERNAME.github.io/IfTomorrow/`.
5. In a fresh browser, using fictional information, open all three guided stories and check that the local AI loads — **Dashboard → Describe my day → Try example → Suggest tasks**. The first model load needs a connection and downloads tens of megabytes.

To update, push reviewed changes to `main` and repeat step 3. To roll back, revert in Git and publish the reviewed revision.

Full instructions, including other static hosts, are in [docs/GITHUB.md](docs/GITHUB.md).

## Built with

Two editions live in this repository.

**0.8.0 — released, in `dist/`.** Zero runtime dependencies, no build step, no
framework. Plain ES modules, Web Crypto, Web Workers, WebAssembly and
`localStorage`. The files you read are the files the browser runs, which is a
property worth having in software that asks families to trust it.

**1.0 — in progress, under `packages/` and `apps/`.** React, Node and Python,
with a zero-knowledge cloud layer.

| Layer | Stack | Package |
| --- | --- | --- |
| Shared domain, schema, sealed envelope | TypeScript, zero dependencies | `packages/core` |
| Interface | React 18, TypeScript, Vite | `apps/web` |
| Sync service | Node 24, Fastify, TypeScript, Postgres | `apps/api` |
| Model tooling | Python 3.12, FastAPI, pytest | `apps/ml` |
| Cross-language ontology | Generated from `packages/core` | `schema/ontology.json` |
| Local stack | Docker Compose, nginx | `infra/` |

The cloud layer is **zero-knowledge**: the client derives the keys and seals the
plan, and the service stores ciphertext it has no way to read. There is no users
table, no email column and no plaintext column — a vault is an opaque identifier
and an opaque blob. That choice rules out server-side search, server-side AI and
cross-user analytics, and it is what keeps the privacy claim below true.

On-device inference stays on-device. The Python service trains and evaluates on
synthetic data and is deliberately not in the path of anyone's care data.

See [docs/ARCHITECTURE-1.0.md](docs/ARCHITECTURE-1.0.md) for the reasoning and
[docs/MIGRATION.md](docs/MIGRATION.md) for what has been ported so far. **0.8.0
is the product; 1.0 is a preview** until the port is complete.

## Run the tests

**363 tests across both editions.** Node.js 24, npm, and Python 3.12 for the
model tooling.

```sh
# 0.8.0, the released app — 45 tests
npm ci --ignore-scripts && npm test

# 1.0 shared domain — 195 tests, build this first
cd packages/core && npm ci --ignore-scripts && npm test

# 1.0 sync service — 22 tests
cd apps/api && npm ci --ignore-scripts && npm test

# 1.0 interface — 71 tests, including real model inference
cd apps/web && npm ci --ignore-scripts && npm test

# 1.0 model tooling — 30 tests
cd apps/ml && python3 -m venv .venv && ./.venv/bin/pip install -e ".[dev]"
./.venv/bin/python -m pytest -q
```

`npm run test:all` runs the JavaScript and TypeScript suites in sequence.

The 0.8.0 suite covers cryptographic round trips, failed unlocks, modified
payloads, format limits, HTML escaping, handover minimisation, schedule
conflicts, calendar privacy, ontology relationships and full interface journeys
in jsdom against the production modules. See [docs/TESTING.md](docs/TESTING.md).

The 1.0 suites add the tests that make the migration safe: **cross-implementation
tests that seal a plan with 1.0 and open it with the live 0.8.0 module and the
reverse**, differential tests asserting both validators accept and reject the
same 41 fixtures, and a suite that tries six ways to push plaintext past the
sync service's boundary and is refused each time.

## How it works

**Storage.** One encrypted envelope per browser origin at `localStorage` key `iftomorrow:1`. Web Crypto derives a non-extractable 256-bit AES-GCM key from the exact UTF-8 passphrase using PBKDF2-HMAC-SHA256 with **600,000 iterations** and a random 16-byte salt. Every encryption uses a fresh random 12-byte IV. A `.ift` export is the same envelope as UTF-8 JSON and derives a separate key with a fresh salt.

**Formats.** The loader accepts `IfTomorrow-1`, `-2` and `-3` and rejects anything else without overwriting existing data. Version 2 added the planner; version 3 added the typed circle, wallet card and opt-in learning.

**Handovers.** Built from a topic allowlist, not a filter — the planner, other profiles and the wallet card cannot leak into a selective export. Only a full backup can be restored.

**On-device AI.** `semantic.js` implements a short English WordPiece tokenizer with attention-masked mean pooling and cosine ranking. `worker.js` runs quantised MiniLM in a same-origin module worker, in batches of six, with inputs truncated to 64 tokens. Search shows at most three results above a 0.28 similarity threshold. No embeddings are persisted and workers are terminated after each query or on lock. A missing model or unsupported browser falls back to manual categorisation and keyword topic search.

**Ontology.** `ontology.js` defines entity types and typed edges — `dependsOn`, `confirmedBy`, `proposedFor`, `fallbackContact`, `needs`, `hasNote` — materialised in memory from a decrypted plan. It is a small application ontology, not a medical terminology or an OWL reasoner.

Deeper detail in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and [docs/ONTOLOGY.md](docs/ONTOLOGY.md).

## Privacy and limitations

> [!IMPORTANT]
> **Use fictional information until you have reviewed the privacy limits.** This independent prototype has not undergone a professional security, accessibility, clinical or safeguarding review.

- There is **no care-data backend**, no account service, no analytics and no advertising.
- There is **no emergency response, treatment advice, monitoring or automatic notification**. Nothing is sent on your behalf — drafts are for you to send through an agreed channel.
- A care note is **not** proof of identity, consent, decision-making authority or safe care.
- A recipient of a handover can copy, photograph, alter or retain it. Read-only is a UI convention, and there is no revocation.
- Anyone who controls the hosting environment can change the JavaScript it serves. Use a dedicated HTTPS origin you control.
- Printed cards and PDFs are plaintext. Never commit a `.ift` or care file to Git, even privately.

Read [SECURITY.md](SECURITY.md) for the threat model and private disclosure process, and [docs/PRIVACY.md](docs/PRIVACY.md) before inviting anyone.

## Documentation

| Guide | What it covers |
| --- | --- |
| [Care circle walkthrough](docs/CARE-CIRCLE.md) | Your first ten minutes |
| [Family and caregiver guide](docs/FAMILIES.md) | Building a guide together, consent and review |
| [Planning, schedules and holidays](docs/PLANNER.md) | Daily use and time away |
| [One plan, three situations](docs/CONTINUITY.md) | Absence, holiday and legacy |
| [Support map and community](docs/COMMUNITY.md) | Reading the diagram, private exchange |
| [Privacy, invitations and alerts](docs/PRIVACY.md) | What is implemented, and what is not |
| [Ontology, AI and analytics](docs/ONTOLOGY.md) | The model and its limitations |
| [Architecture and data format](docs/ARCHITECTURE.md) | Implementation notes |
| [Test plan and release checklist](docs/TESTING.md) | Verification |
| [GitHub Pages setup](docs/GITHUB.md) | Publishing and hosting |
| [1.0 architecture](docs/ARCHITECTURE-1.0.md) | React, Node, Python and the zero-knowledge cloud layer |
| [Migrating from 0.8.0 to 1.0](docs/MIGRATION.md) | What is ported, what is not, and the rules for the rest |

[Release notes](CHANGELOG.md) · [Third-party licences](NOTICE.md) · [Contributing](CONTRIBUTING.md) · [Community expectations](CODE_OF_CONDUCT.md)

## How to help

Try the fictional guide with someone who has never seen the app. Ask which question they would need answered before taking over, and bring that question back here — without anyone's personal details.

Current priorities:

- Testing with assistive technology
- Translations designed with local carers
- Independent security review
- Better support for people who communicate without speech

---

## About the creator

<img src="dist/sun.svg" width="56" align="left" alt="">

### Anurag Sharma

**Concept creator, product designer and author of all original code in IfTomorrow.**

[Anurag Sharma](https://www.linkedin.com/in/anuragsharmapro/) created IfTomorrow as an independent project and built it end to end — the twelve-topic care ontology, the encrypted browser-local data model, the deterministic planner and its conflict detection, the on-device retrieval pipeline, the support-map analytics and the entire interface are his original work, as is every line of code outside the two third-party assets credited in [NOTICE.md](NOTICE.md).

The product follows a single conviction: planning for the day you cannot be there should never require a family to hand their private life to someone else's server. So IfTomorrow has no backend, no account, no API key and no analytics. A plan is encrypted with a passphrase only its owner holds, the AI runs inside the browser rather than in a data centre, and nothing is shared until a person deliberately exports a handover. Those are design decisions, not limitations, and the architecture is documented openly so that anyone can check them rather than take them on trust.

It is released free under the MIT licence because the people who most need continuity planning — unpaid carers, small teams, families holding things together between appointments — are rarely the people a commercial product is built for.

**→ [Connect with Anurag Sharma on LinkedIn](https://www.linkedin.com/in/anuragsharmapro/)**
`https://www.linkedin.com/in/anuragsharmapro/`

If you use, fork, deploy or write about IfTomorrow, please keep this attribution and link the profile above. If this project is useful to you or your organisation, a message on LinkedIn is genuinely welcome — especially from carers, clinicians, accessibility specialists and security reviewers.

You can also cite this work with GitHub's **Cite this repository** button, generated from [CITATION.cff](CITATION.cff).

## Licence

[MIT](LICENSE) © 2026 **Anurag Sharma**.

You are free to use, copy, modify, merge, publish, distribute, sublicense and sell copies of the software, provided the copyright notice and permission notice are kept in all copies or substantial portions.

The bundled model and WebAssembly runtime retain their own licences — [Xenova/all-MiniLM-L6-v2](https://huggingface.co/Xenova/all-MiniLM-L6-v2) under Apache 2.0 and [ONNX Runtime Web](https://github.com/microsoft/onnxruntime) under MIT. Preserve the notices under `dist/ai` when redistributing. See [NOTICE.md](NOTICE.md).

<div align="center">
<br>

**IfTomorrow** · Version 0.8.0 · Community preview · English

Created by **[Anurag Sharma](https://www.linkedin.com/in/anuragsharmapro/)**

</div>
