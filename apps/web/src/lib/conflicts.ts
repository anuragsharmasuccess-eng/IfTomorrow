/**
 * Deterministic schedule conflict detection.
 *
 * No model is involved and none should be. Whether one person has been promised
 * to two places at once is arithmetic, and a probabilistic answer to it would be
 * worse than useless to someone deciding whether a morning is covered.
 *
 * Intervals are half-open [start, end): a routine ending at 08:30 does not clash
 * with one starting at 08:30. Times are wall-clock, matching the 0.8.0
 * behaviour, so a daylight-saving transition shifts nothing.
 */

import { addDays, normaliseAlias, type Day, type Planner, type Task } from "@iftomorrow/core";

export interface Occurrence {
  task: Task;
  day: Day;
  /** Minutes from midnight on `day`. May exceed 1440 when a routine runs past midnight. */
  start: number;
  end: number;
}

export interface Conflict {
  /** The alias double-booked. Never treated as a verified identity. */
  alias: string;
  day: Day;
  first: Occurrence;
  second: Occurrence;
  /** Minutes the two routines overlap. */
  overlap: number;
  /** True when either routine is marked high priority. */
  critical: boolean;
}

function minutesFromMidnight(time: string): number {
  const [hours, minutes] = time.split(":").map(Number);
  return (hours ?? 0) * 60 + (minutes ?? 0);
}

function weekday(day: Day): number {
  return new Date(`${day}T12:00:00Z`).getUTCDay();
}

/** Whether a task's repeat rule puts an occurrence on `day`. */
export function occursOn(task: Task, day: Day): boolean {
  if (day < task.date) return false;
  switch (task.repeat) {
    case "Once":
      return day === task.date;
    case "Daily":
      return true;
    case "Weekdays": {
      const index = weekday(day);
      return index >= 1 && index <= 5;
    }
    case "Weekly":
      return weekday(day) === weekday(task.date);
    case "Monthly":
      return day.slice(8) === task.date.slice(8);
    default:
      return false;
  }
}

/**
 * Expands the planner into occurrences for one day, including any that began
 * the previous evening and run past midnight.
 */
export function occurrencesOn(planner: Planner, day: Day): Occurrence[] {
  const occurrences: Occurrence[] = [];
  const previous = addDays(day, -1);

  for (const task of planner.tasks) {
    if (occursOn(task, day)) {
      const start = minutesFromMidnight(task.time);
      occurrences.push({ task, day, start, end: start + task.minutes });
    }
    // A routine starting late on the previous day can still occupy this one.
    if (occursOn(task, previous)) {
      const start = minutesFromMidnight(task.time);
      const end = start + task.minutes;
      if (end > 1440) {
        occurrences.push({ task, day: previous, start: start - 1440, end: end - 1440 });
      }
    }
  }

  return occurrences.sort((a, b) => a.start - b.start);
}

/**
 * Finds every double booking on `day`.
 *
 * Only the person actually committed is counted. A second contact is someone to
 * ask next, never cover, so it is deliberately ignored here: counting it would
 * report a morning as covered when nobody had agreed to it.
 */
export function conflictsOn(planner: Planner, day: Day): Conflict[] {
  const byAlias = new Map<string, Occurrence[]>();

  for (const occurrence of occurrencesOn(planner, day)) {
    const alias = normaliseAlias(occurrence.task.backup);
    if (alias === "") continue;
    const existing = byAlias.get(alias);
    if (existing) existing.push(occurrence);
    else byAlias.set(alias, [occurrence]);
  }

  const conflicts: Conflict[] = [];
  for (const [alias, occurrences] of byAlias) {
    for (let i = 0; i < occurrences.length; i += 1) {
      for (let j = i + 1; j < occurrences.length; j += 1) {
        const first = occurrences[i]!;
        const second = occurrences[j]!;
        const overlap = Math.min(first.end, second.end) - Math.max(first.start, second.start);
        if (overlap > 0) {
          conflicts.push({
            alias,
            day,
            first,
            second,
            overlap,
            critical: first.task.urgent || second.task.urgent,
          });
        }
      }
    }
  }

  return conflicts;
}

/** Occurrences with nobody committed to them. */
export function uncoveredOn(planner: Planner, day: Day): Occurrence[] {
  return occurrencesOn(planner, day).filter(
    (occurrence) =>
      occurrence.task.state !== "Confirmed" || normaliseAlias(occurrence.task.backup) === "",
  );
}
