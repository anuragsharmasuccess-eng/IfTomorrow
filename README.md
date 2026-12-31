<div align="center">

<img src="dist/sun.svg" width="88" alt="">

# IfTomorrow

**See today's commitments, plan time away, and practise handovers together.**

*A local-first continuity planner for families, carers and small teams — so that if tomorrow changes, the people who step in already know what matters.*

[![Check IfTomorrow](https://github.com/anuragsharmasuccess-eng/IfTomorrow/actions/workflows/test.yml/badge.svg)](https://github.com/anuragsharmasuccess-eng/IfTomorrow/actions/workflows/test.yml)
[![Licence: MIT](https://img.shields.io/badge/Licence-MIT-1f6feb.svg)](LICENSE)
[![Version](https://img.shields.io/badge/version-0.8.0-141637.svg)](CHANGELOG.md)
[![Node](https://img.shields.io/badge/Node-24-5fa04e.svg)](#run-the-tests)
[![No backend](https://img.shields.io/badge/data-stays%20in%20your%20browser-8957e5.svg)](#privacy-and-limitations)

**Created, designed and built by [Anurag Sharma](https://www.linkedin.com/in/anuragsharmapro/)**
Author of code · Concept creator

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

## Try it in three minutes

No install, no account, no sign-up.

1. Open the app and choose **Explore a demo → Explore the dashboard**. Everything in the demo is fictional and edits disappear on exit.
2. Look at **Dashboard**. Breakfast runs 08:00–08:30 and Milo's walk starts at 08:15 — both assigned to Jo. Both need attention.
3. Open **More → Holiday** and read **Largest potential gain**. Reassigning one recurring task resolves both clashes on each of seven days.
4. Enter Jo in **Unavailable backups**, run the scenario, and see which evening calls also lose cover. Clear the field and rerun to compare.
5. Open **Dashboard → Describe my day → Try example → Suggest tasks** to watch the on-device model propose a category and start time. Nothing saves without your action.

Then read the [care circle walkthrough](docs/CARE-CIRCLE.md) and the [planner guide](docs/PLANNER.md).

## Your first real plan

Choose **Start my resilience plan**, enter two aliases, and add one routine or skip it. Review the details and protect the plan with a passphrase of at least 12 characters.

Nothing is written until the final step. Returning to the same browser shows **Open my plan**.

> **Store the passphrase safely. There is no reset and no server-side recovery.**

## Run it on your computer

The application is a static, responsive website. There is no build step, no server process, no remote API and no embedded font. Model files ship in the source and the browser loads them on demand.

```sh
python3 -m http.server 8090 --bind 127.0.0.1 --directory dist
```

Open <http://127.0.0.1:8090>. On Windows substitute `py` for `python3`. Stop with <kbd>Ctrl</kbd>+<kbd>C</kbd>.

Always use the same browser, address and port — the plan is bound to that origin. Opening the HTML as a `file://` document is unsupported. For a phone, host the `dist` folder on a trusted HTTPS origin.

**Requirements:** a modern browser with Web Crypto, local storage, same-origin module workers and WebAssembly.

## Publish it

The repository ships a manual **Publish IfTomorrow** action that runs the tests, verifies the site contents and deploys only `dist` to GitHub Pages.

1. **Settings → Pages → Build and deployment → Source:** GitHub Actions.
2. **Actions → Publish IfTomorrow → Run workflow →** select `main` → **Run workflow**.
3. Follow the environment link once both jobs pass.

Publication is deliberately manual, never automatic on push. Full instructions, including other static hosts, are in [docs/GITHUB.md](docs/GITHUB.md).

## Run the tests

Node.js 24 and npm. The dev dependencies cover tests, formatting and the pinned AI runtime.

```sh
npm ci --ignore-scripts
npm test
```

**45 tests** cover cryptographic round trips, failed unlocks, modified payloads, format limits, HTML escaping, handover minimisation, schedule conflicts, calendar privacy, ontology relationships, classification corrections, and full interface journeys in jsdom against the production modules. See [docs/TESTING.md](docs/TESTING.md).

## How it works

**Storage.** One encrypted envelope per browser origin at `localStorage` key `iftomorrow:1`. Web Crypto derives a non-extractable 256-bit AES-GCM key from the exact UTF-8 passphrase using PBKDF2-HMAC-SHA256 with **600,000 iterations** and a random 16-byte salt. Every encryption uses a fresh random 12-byte IV. A `.ift` export is the same envelope as UTF-8 JSON and derives a separate key with a fresh salt.

**Formats.** The loader accepts `IfTomorrow-1`, `-2` and `-3` and rejects anything else without overwriting existing data. Version 2 added the planner; version 3 added the typed circle, wallet card and opt-in learning.

**Handovers.** Built from a topic allowlist, not a filter — the planner, other profiles and the wallet card cannot leak into a selective export. Only a full backup can be restored.

**On-device AI.** `semantic.js` implements a short English WordPiece tokenizer with attention-masked mean pooling and cosine ranking. `worker.js` runs quantised MiniLM in a same-origin module worker, batches of six, inputs truncated to 64 tokens. Search shows at most three results above a 0.28 similarity threshold. No embeddings are persisted and workers are terminated after each query or on lock. A missing model or unsupported browser falls back to manual categorisation and keyword topic search.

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

[Release notes](CHANGELOG.md) · [Third-party licences](NOTICE.md) · [Contributing](CONTRIBUTING.md) · [Community expectations](CODE_OF_CONDUCT.md)

## How to help

Try the fictional guide with someone who has never seen the app. Ask which question they would need answered before taking over, and bring that question back here — without anyone's personal details.

Current priorities:

- Testing with assistive technology
- Translations designed with local carers
- Independent security review
- Better support for people who communicate without speech

## Author

**Anurag Sharma** — author of code and concept creator.
[LinkedIn](https://www.linkedin.com/in/anuragsharmapro/)

IfTomorrow is an independent project. The concept, product design, ontology, cryptographic data model, planner logic and interface are original work.

## Licence

[MIT](LICENSE) © 2026 Anurag Sharma.

The bundled model and WebAssembly runtime retain their own licences — [Xenova/all-MiniLM-L6-v2](https://huggingface.co/Xenova/all-MiniLM-L6-v2) under Apache 2.0 and [ONNX Runtime Web](https://github.com/microsoft/onnxruntime) under MIT. Preserve the notices under `dist/ai` when redistributing. See [NOTICE.md](NOTICE.md).

<div align="center">
<br>
<sub>Version 0.8.0 · Community preview · English</sub>
</div>
