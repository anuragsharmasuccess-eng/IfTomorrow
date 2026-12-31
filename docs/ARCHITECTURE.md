# Implementation notes

## Boundaries

The deployed product consists of the files under dist. These are the original, editable sources. There is no compilation, server process, remote API or embedded font. The only external link is the author’s LinkedIn profile, opened by the user. The host may apply its own access checks. A loaded page can work without requests for care content, but offline reload is not guaranteed.

| File | Responsibility |
| --- | --- |
| index.html | Entry point, content policy, navigation, author link and dialog |
| app.js | Screen rendering, transitions, forms, in-memory state, downloads and storage |
| core.js | Topic definitions, fictional guide, scenarios, matching, schema and cryptography |
| style.css | Responsive layout, focus indicators and print rules |
| sun.svg, valley.svg | Original decorative artwork |

The UI has four active states. The locked home holds no decrypted guide. The fictional example is editable in memory. The personal guide can be updated and backed up. Opening a file gives a temporary read-only view, even for a full backup. Only a full backup can be restored. Restoring sets the browser guide’s passphrase to the backup passphrase.

## Records and trust boundaries

The plaintext object contains name (up to 48 characters), author (up to 60), kind (plan or handover) and notes keyed by one of the 12 fixed topic identifiers. Each present note holds text (up to 1,600 characters) and a date stored as YYYY-MM-DD in UTC. The fields are self-reported. They are not digital signatures. The app validates supported record shapes and HTML-escapes user-controlled text when rendering.

One encrypted envelope is stored at localStorage key iftomorrow:1. A .ift export is a UTF-8 JSON envelope of the same format. The fields are format (IfTomorrow-1, IfTomorrow-2 or IfTomorrow-3), salt, iv and data. Binary values are Base64. Web Crypto derives a non-extractable 256-bit AES-GCM key from the exact UTF-8 passphrase with PBKDF2-HMAC-SHA256, 600,000 iterations and a random 16-byte salt. Each encryption uses a fresh random 12-byte IV. The authentication tag is included in the Web Crypto ciphertext. A new export derives a separate key with fresh salt. Opening rejects files over 4,000,000 bytes.

Selection constructs a new handover object from a topic allowlist. Names and included note dates are preserved. A full backup includes the entire guide. Keep these actions distinct. Never put care text in URLs, console logs, telemetry or filenames.

Saving compares the prior encrypted snapshot before writing the new one. This reduces accidental multi-tab clobbering but is not a database transaction. A storage change from a different tab resets the interface. The epoch counter prevents stale asynchronous work from reopening a locked session. There is no guaranteed memory wiping. No service worker caches care data.

## Lookup and practice

Search splits the question into unique lowercase English words and ranks the predefined keyword sets by exact overlap. It shows at most three positive matches. The separate semantic search in personal and example guides also compares free text. No search combines instructions. Empty matched sections explicitly request clarification. Rehearsals keep temporary indexes and follow-up identifiers in memory. Completion and section counts are not safety scores.

## Extending the app

Add a stable topic ID, human-readable question, writing prompt and English keywords in core.js. Include it in an appropriate scenario. Update the total, tests and documentation. Keep old IDs readable or design a versioned migration before renaming them. Reject unknown file versions without overwriting existing data. Any future AI integration needs an explicit decision about consent, processing location, supporting evidence and safe handling of missing answers.

## Planner extension in 0.2

dashboard.js renders the daily view, manages temporary drafts and sends text to the same-origin module worker. planner.js checks the schema, enumerates occurrences and compares confirmed assignments by normalised alias and half-open wall-clock intervals. Adjacent dates are inspected for overnight clashes. No schedule is inferred from the device. The weekly percentage is the number of covered open occurrences divided by open occurrences for each date. A blank day has no score.

The optional planner field contains tasks and one trip. Each task includes title, area, person, backup, state, first date, time, minutes, repeat, priority flag and most recent done date. The trip contains from, to, delay and away. The same storage key reads IfTomorrow-1 and IfTomorrow-2. Version 2 introduced the planner. The handover builder explicitly allowlists care fields, excluding the underlying planner from selective exports.

semantic.js implements a short English WordPiece tokenizer, attention-masked mean pooling with unit normalisation and cosine ranking. worker.js runs quantised MiniLM in groups of six, truncating inputs to 64 tokens including special tokens. The highest of five prototype similarities suggests a category. Search displays up to three results above a 0.28 similarity threshold. This is an uncalibrated retrieval heuristic. Distant parts of long notes may be missed. No embeddings are persisted. Workers are terminated after queries or lock. A missing model or unsupported browser falls back to manual categorisation and topic search.

Serve every dist file over HTTPS with .mjs as JavaScript and .wasm as application/wasm. Allow same-origin module workers and WebAssembly compilation. Keep the distribution’s content policy. The model is versioned in source, so no third-party model host is contacted by users. See NOTICE.md.

## Version 3 records

The original name, author and notes form the first Person guide. An optional circle array holds up to 24 additional typed guides. The optional card contains two contact strings and a review date. Learning is a boolean opt-in. Each routine can have a topic, learn flag and alternate alias. Full records retain one encryption boundary and storage key. The profile graph is reconstructed in memory. Read [the ontology guide](ONTOLOGY.md) before modifying a relation.

A read-only handover is constructed from one approved profile with the writer name, type, selected note text and dates. Explicitly selected routine summaries contain title, time, duration, frequency and first date. They do not include the training flag or secondary contact. The underlying planner, other profiles and wallet card are excluded. The same author field is used across the circle. Check all text and metadata before handing it over.

Payloads using new fields are written with the IfTomorrow-3 envelope. The loader accepts versions 1, 2 and 3 and rejects unsupported versions. Older apps cannot read version 3. Keep a tested backup before upgrading.
