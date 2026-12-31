/**
 * IfTomorrow shared domain schema.
 *
 * These types describe the plaintext plan object. The plan is only ever
 * plaintext inside a client. Anything that crosses a network boundary is a
 * sealed Envelope (see envelope.ts), which the server cannot read.
 *
 * The constants below must stay in step with dist/ontology.js and
 * dist/planner.js in the 0.8.0 application until that application is retired.
 * packages/core/test/compat.test.ts asserts they match at build time.
 */

export const TOPIC_IDS = [
  "voice",
  "first",
  "morning",
  "food",
  "day",
  "comfort",
  "evening",
  "contacts",
  "safety",
  "boundaries",
  "next",
  "joy",
] as const;
export type TopicId = (typeof TOPIC_IDS)[number];

export const PROFILE_TYPES = ["Person", "Pet", "Team", "Household"] as const;
export type ProfileType = (typeof PROFILE_TYPES)[number];

/** Which instruction topics each profile type may hold. */
export const ONTOLOGY: Readonly<Record<ProfileType, readonly TopicId[]>> = {
  Person: TOPIC_IDS,
  Pet: ["first", "food", "day", "comfort", "evening", "contacts", "safety", "next"],
  Team: ["first", "day", "contacts", "boundaries", "next"],
  Household: ["first", "day", "contacts", "boundaries", "next"],
};

export const AREAS = ["Family", "Pets", "Work", "Home", "Community", "Finance"] as const;
export type Area = (typeof AREAS)[number];

export const REPEATS = ["Once", "Daily", "Weekdays", "Weekly", "Monthly"] as const;
export type Repeat = (typeof REPEATS)[number];

export const STATES = ["Unassigned", "Asked", "Confirmed", "Declined"] as const;
export type TaskState = (typeof STATES)[number];

export const MINUTES = [15, 30, 45, 60, 90, 120] as const;
export type Minutes = (typeof MINUTES)[number];

/** Maps a planner area onto the profile type whose topics it may reference. */
export const TYPE_FOR_AREA: Readonly<Record<Area, ProfileType>> = {
  Family: "Person",
  Pets: "Pet",
  Work: "Team",
  Community: "Team",
  Home: "Household",
  Finance: "Household",
};

/** An ISO calendar day, YYYY-MM-DD, interpreted as a wall-clock date. */
export type Day = string;
/** A 24-hour wall-clock time, HH:MM. */
export type Clock = string;

export interface Note {
  text: string;
  date: Day;
}

export interface Task {
  title: string;
  area: Area;
  person: string;
  backup: string;
  state: TaskState;
  date: Day;
  time: Clock;
  repeat: Repeat;
  minutes: Minutes;
  urgent: boolean;
  done: Day | "";
  /** Second contact to ask next. Never counted as cover. */
  alternate?: string;
  /** Linked instruction topic, with an opt-in flag for local learning. */
  topic?: TopicId;
  learn?: boolean;
  instruction?: string;
  reviewed?: Day;
  amount?: number;
  cost?: number;
}

export interface Trip {
  from: Day;
  to: Day;
  /** Extra days modelled as a delayed return. A stress test, not saved dates. */
  delay: number;
  away: string;
}

export interface Planner {
  tasks: Task[];
  trip: Trip | null;
}

export interface Profile {
  name: string;
  type: ProfileType;
  notes: Partial<Record<TopicId, Note>>;
}

export interface WalletCard {
  first: string;
  second: string;
  review: string;
}

export interface CheckIn {
  time: Clock;
  last: Day | "";
}

export interface Drill {
  name: string;
  day: Day;
  clear: boolean;
}

/**
 * A full plan, owned by one person and held in one encryption boundary.
 * `kind: "handover"` is the reduced, read-only form given to a helper.
 */
export interface Plan {
  name: string;
  author: string;
  kind: "plan" | "handover";
  notes: Partial<Record<TopicId, Note>>;
  /** Plan only. */
  planner?: Planner;
  circle?: Profile[];
  card?: WalletCard;
  check?: CheckIn;
  drills?: Drill[];
  learning?: boolean;
  offers?: unknown[];
  /** Handover only. */
  routines?: string[];
  type?: ProfileType;
}

export const LIMITS = {
  name: 48,
  profileName: 40,
  author: 60,
  noteText: 1600,
  taskTitle: 110,
  alias: 40,
  instruction: 1000,
  routine: 240,
  cardField: 100,
  tasks: 80,
  routines: 80,
  circle: 24,
  drills: 100,
  money: 100_000_000,
  /** Largest accepted serialised envelope, in bytes. */
  envelopeBytes: 4_000_000,
} as const;

export const DAY_PATTERN = /^\d{4}-\d\d-\d\d$/;
export const CLOCK_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

export function isTopicId(value: unknown): value is TopicId {
  return typeof value === "string" && (TOPIC_IDS as readonly string[]).includes(value);
}

export function isProfileType(value: unknown): value is ProfileType {
  return typeof value === "string" && (PROFILE_TYPES as readonly string[]).includes(value);
}

/**
 * Adds days to a calendar day. Anchored at midday UTC so that the result never
 * shifts across a day boundary through a daylight-saving transition.
 */
export function addDays(day: Day, count: number): Day {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + count);
  return date.toISOString().slice(0, 10);
}

/**
 * The looser of the two day checks in 0.8.0, used for note dates.
 * Accepts any well-formed four-digit year.
 */
export function isDay(value: unknown): value is Day {
  return (
    typeof value === "string" &&
    DAY_PATTERN.test(value) &&
    Number.isFinite(Date.parse(value))
  );
}

/**
 * The stricter check, used for planner dates, check-ins and rehearsal history.
 * Restricted to the 2000s and rejects dates that do not survive a round trip,
 * which filters out 2026-02-31 and similar. Mirrors `validDay` in
 * dist/planner.js, which these fields are validated against in 0.8.0.
 */
export function isCalendarDay(value: unknown): value is Day {
  return (
    typeof value === "string" &&
    /^20\d\d-\d\d-\d\d$/.test(value) &&
    Number.isFinite(Date.parse(value)) &&
    addDays(value, 0) === value
  );
}

/** Alias comparison: trim, lowercase, collapse whitespace. Not identity. */
export function normaliseAlias(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}
