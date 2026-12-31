/**
 * Typed port of the 0.8.0 plan validator (dist/core.js `validate`,
 * dist/planner.js `verifyPlanner`, dist/offers.js `offers`).
 *
 * Two rules govern changes here:
 *
 * 1. This validator must never accept a plan the 0.8.0 validator rejects.
 *    A 1.0 client that writes a plan the 0.8.0 client cannot open would strand
 *    users mid-migration, and there is no passphrase recovery to fall back on.
 *    packages/core/test/validate.test.ts runs both implementations over the
 *    same fixtures and asserts they agree.
 *
 * 2. Validation is construction, not filtering. Every validated value is copied
 *    onto a fresh object, so an unexpected field cannot ride along into storage
 *    or into a handover. This is the same fail-closed approach the 0.8.0
 *    handover builder uses, and it is the reason the planner cannot leak into a
 *    selective export.
 */

import {
  AREAS,
  CLOCK_PATTERN,
  LIMITS,
  MINUTES,
  ONTOLOGY,
  PROFILE_TYPES,
  REPEATS,
  STATES,
  TYPE_FOR_AREA,
  addDays,
  isCalendarDay,
  isDay,
  isProfileType,
  isTopicId,
  normaliseAlias,
  type Area,
  type Clock,
  type Day,
  type Drill,
  type Minutes,
  type Note,
  type Plan,
  type Planner,
  type Profile,
  type Repeat,
  type Task,
  type TaskState,
  type TopicId,
  type Trip,
} from "./schema.js";

export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ValidationError";
  }
}

function fail(message: string): never {
  throw new ValidationError(message);
}

/** Non-empty string within a length limit. Mirrors `valid` in dist/core.js. */
function text(value: unknown, limit: number): value is string {
  return typeof value === "string" && value.trim() !== "" && value.length <= limit;
}

/** String within a length limit, possibly empty. Mirrors `str` in dist/planner.js. */
function maybeText(value: unknown, limit: number): value is string {
  return typeof value === "string" && value.length <= limit;
}

function isClock(value: unknown): value is Clock {
  return typeof value === "string" && CLOCK_PATTERN.test(value);
}

function record(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    fail("Invalid plan");
  }
  return value as Record<string, unknown>;
}

function validateNotes(
  input: unknown,
  allowed: readonly TopicId[] = ONTOLOGY.Person,
): Partial<Record<TopicId, Note>> {
  const source = record(input);
  const notes: Partial<Record<TopicId, Note>> = {};
  for (const [id, raw] of Object.entries(source)) {
    if (!isTopicId(id)) fail("Invalid section");
    if (!allowed.includes(id)) fail("Invalid topic");
    const note = record(raw);
    if (!text(note.text, LIMITS.noteText) || !isDay(note.date)) fail("Invalid section");
    notes[id] = { text: note.text as string, date: note.date as Day };
  }
  return notes;
}

function validateTask(input: unknown): Task {
  const raw = record(input);
  const { title, area, person, backup, state, date, time, repeat, minutes, urgent, done } =
    raw;

  if (
    !maybeText(title, LIMITS.taskTitle) ||
    (title as string).trim() === "" ||
    !maybeText(person, LIMITS.alias) ||
    !maybeText(backup, LIMITS.alias) ||
    (backup as string).includes(",") ||
    !(AREAS as readonly unknown[]).includes(area) ||
    !(STATES as readonly unknown[]).includes(state) ||
    ((backup as string).trim() === "" && state !== "Unassigned") ||
    !isCalendarDay(date) ||
    !isClock(time) ||
    !(REPEATS as readonly unknown[]).includes(repeat) ||
    !(MINUTES as readonly unknown[]).includes(minutes) ||
    typeof urgent !== "boolean" ||
    !(done === "" || isCalendarDay(done))
  ) {
    fail("Invalid responsibility");
  }

  const task: Task = {
    title: title as string,
    area: area as Area,
    person: person as string,
    backup: backup as string,
    state: state as TaskState,
    date: date as Day,
    time: time as Clock,
    repeat: repeat as Repeat,
    minutes: minutes as Minutes,
    urgent: urgent as boolean,
    done: done as Day | "",
  };

  if (raw.alternate !== undefined) {
    if (
      !maybeText(raw.alternate, LIMITS.alias) ||
      raw.alternate.includes(",") ||
      normaliseAlias(raw.alternate) === normaliseAlias(task.backup)
    ) {
      fail("Invalid second contact");
    }
    // An empty second contact is accepted but not stored, so that a cleared
    // field does not persist as an empty alias. Matches dist/planner.js.
    if (raw.alternate !== "") task.alternate = raw.alternate;
  }

  if (raw.topic !== undefined) {
    if (!isTopicId(raw.topic) || typeof raw.learn !== "boolean") {
      fail("Invalid learning label");
    }
    task.topic = raw.topic;
    task.learn = raw.learn as boolean;
  }

  if (raw.instruction !== undefined) {
    if (!maybeText(raw.instruction, LIMITS.instruction) || !isCalendarDay(raw.reviewed)) {
      fail("Invalid instruction");
    }
    task.instruction = raw.instruction;
    task.reviewed = raw.reviewed as Day;
  }

  for (const field of ["amount", "cost"] as const) {
    const value = raw[field];
    if (value !== undefined) {
      if (
        typeof value !== "number" ||
        !Number.isFinite(value) ||
        value < 0 ||
        value > LIMITS.money ||
        // Money is held to two decimal places. Anything finer is a unit error.
        Math.abs(value * 100 - Math.round(value * 100)) > 0.00001 ||
        // A recurring payment only means something in the Finance area.
        (field === "amount" && task.area !== "Finance")
      ) {
        fail("Invalid amount");
      }
      task[field] = value;
    }
  }

  return task;
}

function validateTrip(input: unknown): Trip {
  const raw = record(input);
  if (
    !isCalendarDay(raw.from) ||
    !isCalendarDay(raw.to) ||
    (raw.from as string) > (raw.to as string) ||
    (raw.to as string) > addDays(raw.from as string, 59) ||
    !maybeText(raw.away, 90) ||
    !([0, 1, 2, 3, 7] as unknown[]).includes(raw.delay)
  ) {
    fail("Invalid time away");
  }
  return {
    from: raw.from as Day,
    to: raw.to as Day,
    delay: raw.delay as number,
    away: raw.away as string,
  };
}

export function validatePlanner(input: unknown): Planner {
  const raw = record(input);
  if (!Array.isArray(raw.tasks) || raw.tasks.length > LIMITS.tasks) {
    fail(`Limit of ${LIMITS.tasks} responsibilities`);
  }
  const tasks = raw.tasks.map(validateTask);
  const trip = raw.trip ? validateTrip(raw.trip) : null;
  return { tasks, trip };
}

function validateOffers(input: unknown): unknown[] {
  if (!Array.isArray(input) || input.length > 50) fail("Limit of 50 offers");
  return input.map((entry) => {
    const raw = record(entry);
    if (
      !text(raw.name, LIMITS.alias) ||
      /[,\n\r]/.test(raw.name as string) ||
      !(AREAS as readonly unknown[]).includes(raw.area) ||
      !isClock(raw.start) ||
      !isClock(raw.end) ||
      (raw.start as string) >= (raw.end as string) ||
      !["Daily", "Weekdays", "Weekends"].includes(raw.when as string)
    ) {
      fail("Check name, area and hours");
    }
    return {
      name: (raw.name as string).trim(),
      area: raw.area,
      start: raw.start,
      end: raw.end,
      when: raw.when,
      trusted: raw.trusted === true,
    };
  });
}

function validateProfile(input: unknown, author: string, taken: Set<string>): Profile {
  const raw = record(input);
  if (!text(raw.name, LIMITS.profileName) || !isProfileType(raw.type)) {
    fail("Invalid profile");
  }
  const name = raw.name as string;
  const type = raw.type;
  if (taken.has(normaliseAlias(name))) fail("Invalid profile");
  taken.add(normaliseAlias(name));
  void author;
  return { name, type, notes: validateNotes(raw.notes, ONTOLOGY[type]) };
}

/**
 * Validates and reconstructs a plan. Throws ValidationError on anything the
 * 0.8.0 validator would reject.
 */
export function validatePlan(input: unknown): Plan {
  const raw = record(input);

  if (
    !text(raw.name, LIMITS.name) ||
    !text(raw.author, LIMITS.author) ||
    (raw.kind !== "plan" && raw.kind !== "handover")
  ) {
    fail("Invalid plan");
  }

  const kind = raw.kind;
  const plan: Plan = {
    name: raw.name as string,
    author: raw.author as string,
    kind,
    notes: validateNotes(raw.notes),
  };

  if (kind === "plan") {
    if (raw.offers !== undefined) plan.offers = validateOffers(raw.offers);

    if (raw.check !== undefined) {
      const check = record(raw.check);
      if (!isClock(check.time) || !(check.last === "" || isCalendarDay(check.last))) {
        fail("Invalid check-in");
      }
      plan.check = { time: check.time as Clock, last: check.last as Day | "" };
    }

    if (raw.drills !== undefined) {
      if (!Array.isArray(raw.drills) || raw.drills.length > LIMITS.drills) {
        fail("Invalid history");
      }
      plan.drills = raw.drills.map((entry): Drill => {
        const drill = record(entry);
        if (!text(drill.name, LIMITS.name) || !isCalendarDay(drill.day) || typeof drill.clear !== "boolean") {
          fail("Invalid drill");
        }
        return {
          name: drill.name as string,
          day: drill.day as Day,
          clear: drill.clear as boolean,
        };
      });
    }

    if (raw.planner !== undefined) plan.planner = validatePlanner(raw.planner);

    if (raw.card !== undefined) {
      const card = record(raw.card);
      if (
        !text(card.first, LIMITS.cardField) ||
        !maybeText(card.second, LIMITS.cardField) ||
        !text(card.review, 10)
      ) {
        fail("Invalid card");
      }
      plan.card = {
        first: card.first as string,
        second: card.second as string,
        review: card.review as string,
      };
    }

    if (raw.circle !== undefined) {
      if (!Array.isArray(raw.circle) || raw.circle.length > LIMITS.circle) {
        fail("Circle too large");
      }
      const taken = new Set<string>([normaliseAlias(plan.name)]);
      plan.circle = raw.circle.map((entry) => validateProfile(entry, plan.author, taken));
    }

    if (raw.learning !== undefined) {
      if (typeof raw.learning !== "boolean") fail("Invalid learning option");
      plan.learning = raw.learning;
    }
  }

  if (kind === "handover") {
    if (raw.routines !== undefined) {
      if (
        !Array.isArray(raw.routines) ||
        raw.routines.length > LIMITS.routines ||
        !raw.routines.every((entry) => text(entry, LIMITS.routine))
      ) {
        fail("Invalid routine list");
      }
      plan.routines = raw.routines as string[];
    }
    if (raw.type !== undefined) {
      if (!(PROFILE_TYPES as readonly unknown[]).includes(raw.type)) {
        fail("Invalid handover type");
      }
      plan.type = raw.type as Profile["type"];
    }
  }

  // A task may only reference an instruction topic its area's profile type can
  // hold. Checked last, because it depends on the validated planner.
  const mismatch = plan.planner?.tasks.some(
    (task) => task.topic !== undefined && !ONTOLOGY[TYPE_FOR_AREA[task.area]].includes(task.topic),
  );
  if (mismatch) fail("Invalid task relationship");

  return plan;
}
