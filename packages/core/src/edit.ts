/**
 * Plan editing.
 *
 * Every function here is pure: it takes a plan and returns a new one, validated,
 * leaving the input untouched. Nothing mutates in place.
 *
 * That matters more than it looks. A plan in the 0.8.0 app is edited, re-sealed
 * and written back in one step, and a half-applied edit means a plan that no
 * longer opens. Returning a new validated object means a rejected edit changes
 * nothing at all, so the stored envelope is never left describing a state the
 * validator would refuse.
 *
 * An answer is recorded with the date it was written, in UTC, matching 0.8.0.
 * The date is a record of when somebody wrote something down. It is not a
 * review date and does not mean the instruction is still current — the app says
 * so wherever a date is shown.
 */

import {
  LIMITS,
  ONTOLOGY,
  isProfileType,
  isTopicId,
  normaliseAlias,
  type Day,
  type Plan,
  type Profile,
  type ProfileType,
  type TopicId,
} from "./schema.js";
import { validatePlan } from "./validate.js";

export class EditRejected extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EditRejected";
  }
}

/** Today in UTC, as 0.8.0 stamps it. */
export function today(now: Date = new Date()): Day {
  return now.toISOString().slice(0, 10);
}

export interface NewPlan {
  /** The person the plan is about. */
  name: string;
  /** Who is writing it. Often an alias. */
  author: string;
}

/** Creates an empty plan. Nothing is written until a first answer is saved. */
export function createPlan({ name, author }: NewPlan): Plan {
  if (name.trim() === "" || name.length > LIMITS.name) {
    throw new EditRejected(`A name is required, up to ${LIMITS.name} characters`);
  }
  if (author.trim() === "" || author.length > LIMITS.author) {
    throw new EditRejected(`A writer's name is required, up to ${LIMITS.author} characters`);
  }
  return validatePlan({ name, author, kind: "plan", notes: {} });
}

function requirePlan(plan: Plan): void {
  if (plan.kind !== "plan") {
    throw new EditRejected("A handover is read-only and cannot be edited");
  }
}

function isMainProfile(plan: Plan, profileName: string): boolean {
  return normaliseAlias(profileName) === normaliseAlias(plan.name);
}

export interface WriteNote {
  /** The profile the answer belongs to: the plan's own name, or a circle member. */
  profile: string;
  topic: TopicId;
  /** The answer. Empty or whitespace removes the note, as in 0.8.0. */
  text: string;
  /** Overridden only by tests; defaults to today in UTC. */
  date?: Day;
  /**
   * Required when the profile is not yet in the circle. A profile is created
   * lazily, on its first answer.
   */
  type?: ProfileType;
}

/**
 * Writes or clears one answer.
 *
 * One answer at a time is a deliberate constraint carried over from 0.8.0.
 * These conversations happen in short pieces, often interrupted, and a form
 * that saves twelve answers at once loses eleven of them when somebody has to
 * stop.
 */
export function writeNote(plan: Plan, request: WriteNote): Plan {
  requirePlan(plan);
  if (!isTopicId(request.topic)) {
    throw new EditRejected(`Unknown topic: ${JSON.stringify(request.topic)}`);
  }

  const next: Plan = structuredClone(plan);
  const text = request.text;
  const stamp = request.date ?? today();

  if (isMainProfile(plan, request.profile)) {
    applyNote(next, "Person", request.topic, text, stamp);
    return validatePlan(next);
  }

  const alias = normaliseAlias(request.profile);
  if (alias === "") throw new EditRejected("A profile name is required");

  // Deliberately not initialised here. An empty `circle` array is not the same
  // as no circle: it is defined, so detectFormat would raise the envelope to
  // IfTomorrow-3 and a plan that older clients could read would stop opening
  // for them. The array is only created when there is something to put in it.
  let member = next.circle?.find((entry) => normaliseAlias(entry.name) === alias);

  if (!member) {
    if (text.trim() === "") {
      // Nothing to clear, and creating an empty profile in order to delete a
      // note that was never written would be a surprising side effect.
      return validatePlan(next);
    }
    if (!request.type || !isProfileType(request.type)) {
      throw new EditRejected(
        `A profile type is required to add ${JSON.stringify(request.profile)}`,
      );
    }
    if ((next.circle?.length ?? 0) >= LIMITS.circle) {
      throw new EditRejected(`A maximum of ${LIMITS.circle} additional profiles is supported`);
    }
    member = { name: request.profile, type: request.type, notes: {} };
    next.circle = [...(next.circle ?? []), member];
  }

  applyNote(member, member.type, request.topic, text, stamp);
  return validatePlan(next);
}

function applyNote(
  target: { notes: Partial<Record<TopicId, { text: string; date: Day }>> },
  type: ProfileType,
  topic: TopicId,
  text: string,
  date: Day,
): void {
  if (!ONTOLOGY[type].includes(topic)) {
    throw new EditRejected(`A ${type} profile has no ${JSON.stringify(topic)} question`);
  }
  if (text.trim() === "") {
    delete target.notes[topic];
    return;
  }
  if (text.length > LIMITS.noteText) {
    throw new EditRejected(`An answer may be up to ${LIMITS.noteText} characters`);
  }
  target.notes[topic] = { text, date };
}

export function clearNote(plan: Plan, profile: string, topic: TopicId): Plan {
  return writeNote(plan, { profile, topic, text: "" });
}

export interface NewProfile {
  name: string;
  type: ProfileType;
}

/** Adds a profile to the circle, with no answers yet. */
export function addProfile(plan: Plan, profile: NewProfile): Plan {
  requirePlan(plan);
  if (profile.name.trim() === "" || profile.name.length > LIMITS.profileName) {
    throw new EditRejected(`A name is required, up to ${LIMITS.profileName} characters`);
  }
  if (!isProfileType(profile.type)) {
    throw new EditRejected(`Unknown profile type: ${JSON.stringify(profile.type)}`);
  }

  const alias = normaliseAlias(profile.name);
  const next: Plan = structuredClone(plan);
  const existing = next.circle ?? [];

  if (alias === normaliseAlias(next.name)) {
    throw new EditRejected("That name is already the plan's own profile");
  }
  if (existing.some((entry) => normaliseAlias(entry.name) === alias)) {
    throw new EditRejected(`${profile.name} is already in this circle`);
  }
  if (existing.length >= LIMITS.circle) {
    throw new EditRejected(`A maximum of ${LIMITS.circle} additional profiles is supported`);
  }

  // Assigned only once the checks pass, so a rejected add leaves no empty array
  // behind to raise the envelope version. See writeNote for why that matters.
  next.circle = [...existing, { name: profile.name, type: profile.type, notes: {} }];
  return validatePlan(next);
}

/**
 * Removes a profile and every answer written for it.
 *
 * Routines naming this profile are deliberately left alone. Someone may still
 * depend on them, and quietly deleting a commitment because a guide was tidied
 * up is how a morning stops being covered without anybody noticing. The caller
 * is told what still refers to the profile so it can say so.
 */
export function removeProfile(plan: Plan, name: string): { plan: Plan; routinesLeft: string[] } {
  requirePlan(plan);
  const alias = normaliseAlias(name);
  if (alias === normaliseAlias(plan.name)) {
    throw new EditRejected("The plan's own profile cannot be removed");
  }

  const next: Plan = structuredClone(plan);
  const before = next.circle?.length ?? 0;
  next.circle = (next.circle ?? []).filter((entry) => normaliseAlias(entry.name) !== alias);
  if (next.circle.length === before) {
    throw new EditRejected(`No profile named ${JSON.stringify(name)}`);
  }
  if (next.circle.length === 0) delete next.circle;

  const routinesLeft = (next.planner?.tasks ?? [])
    .filter((task) => normaliseAlias(task.person) === alias)
    .map((task) => task.title);

  return { plan: validatePlan(next), routinesLeft };
}

/** Renames the writer across the plan. 0.8.0 uses one author for every profile. */
export function setAuthor(plan: Plan, author: string): Plan {
  requirePlan(plan);
  if (author.trim() === "" || author.length > LIMITS.author) {
    throw new EditRejected(`A writer's name is required, up to ${LIMITS.author} characters`);
  }
  return validatePlan({ ...structuredClone(plan), author });
}

export interface Progress {
  answered: number;
  total: number;
  /** Topics with no answer yet, in canonical order. */
  remaining: TopicId[];
}

/**
 * Counts answers for a profile.
 *
 * Returned as a count and a list, never as a percentage or a score. A number
 * that looks like readiness invites somebody to treat a plan as sufficient, and
 * the app has no basis for that judgement.
 */
export function progressFor(profile: Profile): Progress {
  const allowed = ONTOLOGY[profile.type];
  const remaining = allowed.filter((topic) => !profile.notes[topic]);
  return {
    answered: allowed.length - remaining.length,
    total: allowed.length,
    remaining: [...remaining],
  };
}
