# Care ontology, analytics and learning

## What the model represents

This is a small application ontology implemented in dist/ontology.js. It defines entity types, permitted instruction topics and typed edges. It is not a medical terminology or an OWL reasoner. buildGraph materialises the relationships in memory from a decrypted plan. Node indexes exist for that snapshot only.

| Subject | Relationship | Object | Meaning |
| --- | --- | --- | --- |
| Profile | dependsOn | Task | Profile alias matches the person or group on the routine |
| Task | confirmedBy | Helper | Recorded agreement, still subject to time conflicts |
| Task | proposedFor | Helper | Named primary with a status other than confirmed |
| Task | fallbackContact | Helper | Someone to ask next, never counted as cover |
| Task | needs | Instruction | Topic linked by the user |
| Profile | hasNote | Instruction | An answer exists in this profile |

Profile types constrain the available questions. A person can have 12 instruction topics, a pet eight, and a team or household five each. Family, Pets, Work, Community and Home map to Person, Pet, Team, Team and Household. Alias matching trims, lowercases and collapses whitespace. The user must distinguish people with the same name. Do not treat an alias as verified identity.

For each profile the app checks first contact on arrival and trusted contacts. People also need communication preferences and pets need food information. The routine links add other relevant topics. Empty answers form a follow-up list. Note presence says nothing about correctness. Neither profile counts nor rehearsal outcomes measure real-world safety.

## Three separate computations

1. **Semantic ranking.** The bundled MiniLM encoder is fixed. It suggests broad task categories and finds related entries within the selected profile. Ask also uses keyword lookup. It shows saved text rather than generating new instructions.
2. **Personal topic classification.** With personal learning enabled, the user can approve a task title and its topic. The classifier rebuilds its counts automatically from the current approved records when a prediction is requested. It uses the applicable profile type, short English seed vocabularies, distinct lowercased tokens and additive smoothing. Each approved matching token contributes three counts. Scores are sums of log token probabilities with equal class priors. Unknown tokens do not contribute. If there is no known word or a narrow winning margin, it abstains. The result is a suggested note category, not an assessment of care needs. It can misclassify unusual or overlapping wording.
3. **Schedule analytics.** Confirmations, recurrence, overlap, absence and counterfactual reassignment are calculated with deterministic rules in planner.js. No language model changes the recorded confirmation, sends messages or selects recipients.

## Try a correction

Use the fictional example. Go to **Insights → Try a routine title** and enter “Collect groceries” with the Person type. Check which words and approved examples contributed. Try a novel phrase, for example “blue lantern”. Add a Family routine with that title, link it to a topic, tick the learning approval and save. Ask for the same suggestion again. Change the approved label and test again. In Insights forget the example and repeat.

Personalisation is off for newly created circles. The example includes four fictional approvals. Pausing ignores custom data but preserves approvals. Forgetting removes the approval, leaving the task and linked note intact. Deleting a task also removes its influence. Older backup copies still contain earlier approvals. A restored backup can therefore restore personalisation. The model shares examples across profiles of the same type inside one vault. It does not train on free-text care notes, contact fields, wallet cards, health status or other users. Keep identifying details out of routine titles. No cloud fine-tuning or autonomous ontology editing occurs.

## Metrics and limitations

Today and Insights use seven calendar days beginning today. Coverage counts non-completed occurrences with a recorded confirmation, excluding known absences and overlapping bookings. A profile with one or more such gaps counts once in the affected-profile metric. An unlinked task can cause a gap without contributing a profile. Helpers with secondary roles are not treated as confirmed. Insights shows the effect of withdrawing named cover. The simulation is a hypothetical scenario, not a forecast of a person's reliability.

Cover now groups open occurrences by responsibility for today and tomorrow or the next seven days. Counts include occurrences while cards group repeating responsibilities. The window includes unfinished entries earlier today. Reviewing one repeating responsibility can affect the entire series. No phone or wearable observations are used.
