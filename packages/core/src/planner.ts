/**
 * Planner editing: routines, trips and check-ins.
 *
 * Pure, like the rest of the editing layer. Each function returns a new
 * validated plan and leaves the input alone.
 *
 * Two properties are worth knowing before changing anything here.
 *
 * The planner object is created lazily and removed when it is empty, for the
 * same reason the circle is: an empty `planner` is still *defined*, so
 * detectFormat would raise the envelope to IfTomorrow-2 and a plan that older
 * clients could read would stop opening for them. A plan whose last routine is
 * deleted goes back to version 1.
 *
 * Tasks are addressed by index, matching the array in 0.8.0. That is fragile
 * under concurrent edits, which is exactly why every write goes through the
 * expected-previous-envelope guard in the client: two tabs cannot both believe
 * index 3 is the same routine.
 */

import {
  LIMITS,
  type Area,
  type CheckIn,
  type Clock,
  type Day,
  type Minutes,
  type Plan,
  type Planner,
  type Repeat,
  type Task,
  type TaskState,
  type TopicId,
  type Trip,
} from "./schema.js";
import { EditRejected, today } from "./edit.js";
import { validatePlan } from "./validate.js";

/** Trip lengths 0.8.0 accepts as a delayed return. */
export const DELAYS = [0, 1, 2, 3, 7] as const;
/** The longest trip 0.8.0 will store, in days. */
export const MAX_TRIP_DAYS = 59;

export interface TaskDraft {
  title: string;
  area: Area;
  /** Who the routine is for. Matched against profile names, normalised. */
  person: string;
  /** Who has been asked to cover it. Empty only while Unassigned. */
  backup: string;
  state: TaskState;
  date: Day;
  time: Clock;
  repeat: Repeat;
  minutes: Minutes;
  /** High priority. Raises a conflict involving this routine as critical. */
  urgent: boolean;
  done?: Day | "";
  /** Someone to ask next. Never counted as cover. */
  alternate?: string;
  topic?: TopicId;
  learn?: boolean;
  instruction?: string;
  reviewed?: Day;
  /** A recurring payment. Finance routines only. */
  amount?: number;
  cost?: number;
}

/** A blank routine, for a form to start from. */
export function blankTask(now: Date = new Date()): TaskDraft {
  return {
    title: "",
    area: "Family",
    person: "",
    backup: "",
    state: "Unassigned",
    date: today(now),
    time: "09:00",
    repeat: "Daily",
    minutes: 30,
    urgent: false,
    done: "",
  };
}

function plannerOf(plan: Plan): Planner {
  return plan.planner ?? { tasks: [], trip: null };
}

/**
 * Writes a planner back, dropping it entirely when it holds nothing.
 * See the note at the top of this file for why the empty case matters.
 */
function withPlanner(plan: Plan, planner: Planner): Plan {
  const next: Plan = structuredClone(plan);
  if (planner.tasks.length === 0 && planner.trip === null) {
    delete next.planner;
  } else {
    next.planner = planner;
  }
  return validatePlan(next);
}

function requirePlan(plan: Plan): void {
  if (plan.kind !== "plan") {
    throw new EditRejected("A handover is read-only and cannot be edited");
  }
}

function requireIndex(planner: Planner, index: number): void {
  if (!Number.isInteger(index) || index < 0 || index >= planner.tasks.length) {
    throw new EditRejected(`No routine at position ${index}`);
  }
}

/**
 * Turns a draft into a task.
 *
 * Only the fields 0.8.0 stores are carried, and optional ones are omitted
 * rather than written as empty values: an empty `alternate` stored as `""`
 * would persist a cleared field, and `topic` without `learn` would be rejected
 * by the validator.
 */
function toTask(draft: TaskDraft): Task {
  const task: Task = {
    title: draft.title,
    area: draft.area,
    person: draft.person,
    backup: draft.backup,
    state: draft.state,
    date: draft.date,
    time: draft.time,
    repeat: draft.repeat,
    minutes: draft.minutes,
    urgent: draft.urgent,
    done: draft.done ?? "",
  };
  if (draft.alternate !== undefined && draft.alternate.trim() !== "") {
    task.alternate = draft.alternate;
  }
  if (draft.topic !== undefined) {
    task.topic = draft.topic;
    task.learn = draft.learn ?? false;
  }
  if (draft.instruction !== undefined && draft.instruction.trim() !== "") {
    task.instruction = draft.instruction;
    task.reviewed = draft.reviewed ?? today();
  }
  if (draft.amount !== undefined) task.amount = draft.amount;
  if (draft.cost !== undefined) task.cost = draft.cost;
  return task;
}

export function addTask(plan: Plan, draft: TaskDraft): Plan {
  requirePlan(plan);
  const planner = plannerOf(plan);
  if (planner.tasks.length >= LIMITS.tasks) {
    throw new EditRejected(`A maximum of ${LIMITS.tasks} routines is supported`);
  }
  return withPlanner(plan, { ...planner, tasks: [...planner.tasks, toTask(draft)] });
}

export function updateTask(plan: Plan, index: number, draft: TaskDraft): Plan {
  requirePlan(plan);
  const planner = plannerOf(plan);
  requireIndex(planner, index);
  const tasks = [...planner.tasks];
  tasks[index] = toTask(draft);
  return withPlanner(plan, { ...planner, tasks });
}

export function removeTask(plan: Plan, index: number): Plan {
  requirePlan(plan);
  const planner = plannerOf(plan);
  requireIndex(planner, index);
  return withPlanner(plan, {
    ...planner,
    tasks: planner.tasks.filter((_, position) => position !== index),
  });
}

/**
 * Records who has agreed to cover a routine.
 *
 * Only `Confirmed` counts as cover anywhere in the product, so this is the one
 * edit that changes whether a morning is covered. Clearing the backup forces the
 * state back to `Unassigned`, because a confirmed routine with nobody named
 * would read as covered while nobody had agreed to it.
 */
export function setCover(plan: Plan, index: number, state: TaskState, backup: string): Plan {
  requirePlan(plan);
  const planner = plannerOf(plan);
  requireIndex(planner, index);
  const existing = planner.tasks[index]!;
  const trimmed = backup.trim();
  const tasks = [...planner.tasks];
  tasks[index] = {
    ...existing,
    backup,
    state: trimmed === "" ? "Unassigned" : state,
  };
  return withPlanner(plan, { ...planner, tasks });
}

/** Records that a routine was done, defaulting to today in UTC. */
export function markDone(plan: Plan, index: number, day?: Day): Plan {
  requirePlan(plan);
  const planner = plannerOf(plan);
  requireIndex(planner, index);
  const tasks = [...planner.tasks];
  tasks[index] = { ...tasks[index]!, done: day ?? today() };
  return withPlanner(plan, { ...planner, tasks });
}

export interface TripDraft {
  from: Day;
  to: Day;
  /** Extra days modelled as a late return. A stress test, not saved dates. */
  delay: (typeof DELAYS)[number];
  /** A helper who is also away. Optional. */
  away?: string;
}

/**
 * Saves or clears the trip.
 *
 * The delay is deliberately separate from the saved dates: it answers "what if
 * we come back late" without changing what anyone has been asked to cover. A
 * trip that actually runs longer has to have its dates extended, and the app
 * says so, because drafts are built from the saved dates alone.
 */
export function setTrip(plan: Plan, trip: TripDraft | null): Plan {
  requirePlan(plan);
  const planner = plannerOf(plan);
  if (trip === null) {
    return withPlanner(plan, { ...planner, trip: null });
  }
  if (trip.from > trip.to) {
    throw new EditRejected("A trip cannot end before it begins");
  }
  const next: Trip = {
    from: trip.from,
    to: trip.to,
    delay: trip.delay,
    away: trip.away ?? "",
  };
  return withPlanner(plan, { ...planner, trip: next });
}

/**
 * Saves or clears the daily check-in.
 *
 * Nothing watches this. There is no monitoring, no escalation and no alert if a
 * check-in is missed: the status refreshes when the dashboard is next opened and
 * that is all. Treating it as a safety net is the misunderstanding worth
 * preventing, so the interface says so wherever it appears.
 */
export function setCheckIn(plan: Plan, check: CheckIn | null): Plan {
  requirePlan(plan);
  const next: Plan = structuredClone(plan);
  if (check === null) {
    delete next.check;
  } else {
    next.check = { time: check.time, last: check.last };
  }
  return validatePlan(next);
}

export interface PlannerSummary {
  routines: number;
  /** Routines with nobody confirmed. */
  uncovered: number;
  /** Uncovered routines marked high priority. */
  criticalUncovered: number;
  hasTrip: boolean;
}

/** Counts, not a score. The reasoning is the same as everywhere else. */
export function summarise(plan: Plan): PlannerSummary {
  const tasks = plan.planner?.tasks ?? [];
  const uncovered = tasks.filter(
    (task) => task.state !== "Confirmed" || task.backup.trim() === "",
  );
  return {
    routines: tasks.length,
    uncovered: uncovered.length,
    criticalUncovered: uncovered.filter((task) => task.urgent).length,
    hasTrip: Boolean(plan.planner?.trip),
  };
}

export type { Minutes, Repeat, TaskState, Area, CheckIn };
