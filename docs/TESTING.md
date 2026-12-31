# Verification and release checklist

From a clean checkout use Node 24, npm ci --ignore-scripts and npm test. Version 0.4 adds finance, draft and scenario coverage. Five ontology tests exercise graph relationships, secondary helpers, classification corrections, validation and encrypted profile separation. Two additional interface journeys cover the model controls, wallet card, handover selection and a second profile. In addition to the original eleven cases below, ten planner tests cover scheduling, conflicts, travel scenarios, calendar privacy and compatibility. A real model test checks two example classifications. A third DOM test exercises holiday changes and backup edits. The included workflow repeats them on pushes and pull requests.

## Coverage

- Nine core tests cover blank guides, topic coverage, lookup and unknown answers, handover minimisation, encrypted storage, round trip, fresh IVs, failed unlock, modified data, format limits and escaping.
- The original two DOM journeys use jsdom with production modules. The first rehearses a gap, updates the fictional example and verifies no persisted demo guide. The second creates a private guide, saves two notes, locks, rejects an incorrect passphrase, reopens, exports a backup and filtered copy, erases, opens a read-only handover, rejects restoring it and restores a full guide.
- File selection, downloads and dialog primitives are simulated in the DOM tests. Real Web Crypto runs. Separate desktop browser checks exercised the home page, author credit, fictional guide, note retrieval and missing overnight answer.

## Before real use

Record browser, device, version, observed result and responsible reviewer. Use invented notes. The following checks remain for physical devices and independent reviewers.

- [ ] Test narrow phones, tablets, large text, landscape rotation, keyboard-only use, VoiceOver and TalkBack.
- [ ] Download a full backup and a handover on different devices. Reopen with the correct passphrases, compare every included field and verify omissions.
- [ ] Test missing storage, interrupted writes, damaged files, an old version, a full disk, two tabs, inactivity and switching away mid-edit.
- [ ] Check print preview for long answers and confirm that no unselected section, home page or navigation appears.
- [ ] Confirm that clinical or legal questions never produce invented advice and unrecognised questions show a gap.
- [ ] Inspect network traffic on the chosen host, device-level caches and browser backups. Confirm that no content appears in logs.
- [ ] Ask people who receive care and people who provide it to assess language, dignity, consent and practical usability. Complete independent security and safeguarding reviews.

Do not infer clinical suitability, accessibility conformance or formal security assurance from automated test results.
