# Privacy, limitations and vulnerability reporting

**This is an unaudited community preview. Use fictional data for trials.** No certification, regulated-care approval or compliance assessment is implied.

| Concern | Current behaviour and remaining risk |
| --- | --- |
| Someone copies browser storage or a file | The saved payload is encrypted. A weak or disclosed passphrase can expose it. An attacker can see file size and timing. |
| A trusted person receives a handover | Only selected sections are copied along with the name, writer and note dates. Read-only is a UI convention. Recipients can copy, photograph, alter or retain information. There is no revocation. |
| A device is shared or lost | Lock when leaving. Browser storage, device backups, password managers, keyboards and screen previews are outside the app’s control. Deletion is not forensic erasure. |
| A host or browser extension is compromised | Active code can read unlocked information. Use a trusted, dedicated HTTPS origin or reviewed local copy. Review hosting scripts, source changes and administrative access. |
| An export or passphrase is lost | No server recovery, key escrow or automatic sync exists. Verify a backup and agree a safe recovery process in advance. |
| A contact or instruction becomes outdated | Dates indicate record edits. Verify identity, agreement and current instructions independently. Replace stale copies. |
| A PDF is made | Printed files are plaintext. Print queues, browser previews and shared folders may keep copies. |

Take care with the permission checkbox. It records an acknowledgement at the time of use and cannot verify consent, capacity or authority. Permission to care for a person is separate from permission to share their information. The app does not create a signed consent log.

For maintainers, use dedicated hosting, restrict repository write access, review changes with another person and disable analytics or session recording. Consider host-level framing protections, referrer restrictions and appropriate caching. Review storage, passphrase handling, assistive technology, safeguarding and relevant local obligations with specialists before field use.

## Report privately

Use GitHub’s private vulnerability reporting via the repository Security tab when enabled. Otherwise ask the maintainer to enable it without publishing details. Supply the affected release, steps, expected result and impact using invented examples. Never attach a real plan, care file, secret or photograph. Maintainers should coordinate a fix, add regression coverage and agree a disclosure date with the reporter.

## Planner and AI

Scheduling records and care notes share one encrypted plan and one passphrase. Keep confidential employer information in approved work systems. Use aliases and non-sensitive descriptions here. The AI worker loads bundled code and model assets from the hosting origin. Prompts and matches remain in browser memory. The host can observe asset requests. The model may suggest irrelevant records, so never infer a person's agreement from its output.

The clipboard, printed documents and imported calendar events are outside this protection. Calendar times can expose patterns. Clear clipboard history and remove stale events as appropriate. The app does not check live availability or monitor for missed check-ins.

## Multiple profiles

All profiles share one passphrase and the same writer name. Never give a helper the complete backup when only one handover is intended. Handovers now support explicitly selected routine summaries. Review each title for identifying data. Local learning uses approved titles and topics across the same profile type. Pause or forget approvals under Insights. The optional printed card is plaintext and can be read by anyone who finds it. Do not include a password, dependent's location or medical details.
