/**
 * The handover builder.
 *
 * This is the most dangerous code in the product. Everything else keeps care
 * data in one place; this deliberately takes some of it out and gives it to
 * somebody else. A bug here does not corrupt a file, it discloses a private
 * life to a person who was never meant to read it.
 *
 * So it is built as an allowlist, three times over:
 *
 *   1. Notes are copied only for topics the caller explicitly named, that the
 *      profile actually holds, and that the profile's type is allowed to hold.
 *   2. Routine summaries must appear verbatim in the list this module itself
 *      generated for that profile. A caller cannot invent a line, and cannot
 *      pass a summary belonging to a different profile.
 *   3. The result is a freshly constructed object, then put through
 *      validatePlan, which drops every plan-only field by construction.
 *
 * What a handover never contains: the planner, any other profile, the wallet
 * card, check-ins, rehearsal history, helper offers, the learning flag, second
 * contacts, or the opt-in topic labels on a routine. Those are not filtered
 * out — they are never put in.
 */

import {
  ONTOLOGY,
  TOPIC_IDS,
  TYPE_FOR_AREA,
  normaliseAlias,
  type Plan,
  type Profile,
  type TopicId,
} from "./schema.js";
import { validatePlan } from "./validate.js";

export class HandoverRejected extends Error {
  constructor(message: string) {
    super(message);
    this.name = "HandoverRejected";
  }
}

export interface HandoverSelection {
  /** Name of the profile being handed over: the plan's own, or one in the circle. */
  profile: string;
  /** Topics approved for this recipient. Anything else is left behind. */
  topics: readonly TopicId[];
  /**
   * Routine summaries approved for this recipient, exactly as
   * `routineSummaries` returned them.
   */
  routines?: readonly string[];
}

/**
 * The profiles a plan contains.
 *
 * The plan's own name is the first Person profile. Circle members follow. A
 * name appearing only as the subject of a routine is included too, because
 * someone may be depended upon without having a written guide yet — handing
 * over their routines is still meaningful.
 */
export function profiles(plan: Plan): Profile[] {
  const list: Profile[] = [{ name: plan.name, type: "Person", notes: plan.notes }];
  for (const member of plan.circle ?? []) {
    list.push(member);
  }
  for (const task of plan.planner?.tasks ?? []) {
    const alias = normaliseAlias(task.person);
    if (alias === "") continue;
    if (list.some((entry) => normaliseAlias(entry.name) === alias)) continue;
    list.push({ name: task.person, type: TYPE_FOR_AREA[task.area], notes: {} });
  }
  return list;
}

export function findProfile(plan: Plan, name: string): Profile | null {
  const alias = normaliseAlias(name);
  return profiles(plan).find((entry) => normaliseAlias(entry.name) === alias) ?? null;
}

/**
 * The routine summaries that may be offered for a profile.
 *
 * Only routines whose subject is this profile. A routine someone else depends
 * on is not this recipient's business, even if the same helper covers both.
 *
 * The format matches 0.8.0 exactly, so a summary written by either edition
 * reads the same to a recipient. Note what it omits: the backup's name, the
 * second contact, the opt-in topic label and the task's state. A handover says
 * what happens and when, not who else was asked.
 */
export function routineSummaries(plan: Plan, profileName: string): string[] {
  const alias = normaliseAlias(profileName);
  return (plan.planner?.tasks ?? [])
    .filter((task) => normaliseAlias(task.person) === alias)
    .map(
      (task) =>
        `${task.title} · ${task.time} · ${task.minutes} min · ${task.repeat} from ${task.date}`,
    );
}

export interface HandoverPreview {
  /** Exactly what the recipient will be able to read. */
  handover: Plan;
  /** Topics asked for but not included, and why. */
  omitted: Array<{ topic: TopicId; reason: "not written" | "not allowed for this profile type" }>;
}

/**
 * Builds a handover, and reports what was left out and why.
 *
 * Silently dropping a requested topic is how somebody comes to believe they
 * shared an instruction they did not share. The omissions are returned so the
 * interface can show them before anything is exported.
 */
export function previewHandover(plan: Plan, selection: HandoverSelection): HandoverPreview {
  if (plan.kind !== "plan") {
    throw new HandoverRejected("A handover can only be built from a plan");
  }

  const profile = findProfile(plan, selection.profile);
  if (!profile) {
    throw new HandoverRejected(`No profile named ${JSON.stringify(selection.profile)}`);
  }

  const allowed = ONTOLOGY[profile.type];
  const omitted: HandoverPreview["omitted"] = [];
  const notes: Partial<Record<TopicId, { text: string; date: string }>> = {};

  // Iterate the canonical topic order rather than the caller's, so the output
  // does not depend on the order boxes were ticked.
  const requested = new Set(selection.topics);
  for (const topic of TOPIC_IDS) {
    if (!requested.has(topic)) continue;
    if (!allowed.includes(topic)) {
      omitted.push({ topic, reason: "not allowed for this profile type" });
      continue;
    }
    const note = profile.notes[topic];
    if (!note) {
      omitted.push({ topic, reason: "not written" });
      continue;
    }
    notes[topic] = { text: note.text, date: note.date };
  }

  // Unknown topics cannot reach here through the type system, but a caller
  // crossing a network boundary is not type-checked.
  for (const topic of requested) {
    if (!(TOPIC_IDS as readonly string[]).includes(topic)) {
      throw new HandoverRejected(`Unknown topic: ${JSON.stringify(topic)}`);
    }
  }

  const available = routineSummaries(plan, profile.name);
  const routines: string[] = [];
  for (const summary of selection.routines ?? []) {
    if (!available.includes(summary)) {
      // Refuse rather than drop. A summary that is not on the list is either a
      // bug or an attempt to attach something to this handover, and both are
      // worth failing loudly.
      throw new HandoverRejected(
        "A selected routine does not belong to this profile. Rebuild the selection.",
      );
    }
    routines.push(summary);
  }

  const handover: Plan = {
    name: profile.name,
    author: plan.author,
    kind: "handover",
    type: profile.type,
    notes,
  };
  if (routines.length > 0) {
    // Preserve the order the routines are generated in, not the order chosen.
    handover.routines = available.filter((summary) => routines.includes(summary));
  }

  // Validating here means a handover can never be built that 0.8.0 would
  // refuse to open.
  return { handover: validatePlan(handover), omitted };
}

export function buildHandover(plan: Plan, selection: HandoverSelection): Plan {
  return previewHandover(plan, selection).handover;
}

/** Fields a handover must never carry. Asserted in tests and used by callers. */
export const FORBIDDEN_IN_HANDOVER = [
  "planner",
  "circle",
  "card",
  "check",
  "drills",
  "offers",
  "learning",
] as const;
