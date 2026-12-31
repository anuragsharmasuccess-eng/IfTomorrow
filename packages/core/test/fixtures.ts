/**
 * Shared fixtures for the differential tests.
 *
 * `ACCEPTED` must validate identically under both the 0.8.0 validator and the
 * 1.0 port. `REJECTED` must be refused by both. Add a case here whenever a
 * validation rule changes, on either side.
 */

import type { Plan } from "../src/schema.js";

export function minimalPlan(): Plan {
  return {
    name: "Maya",
    author: "Jo",
    kind: "plan",
    notes: {
      voice: { text: "I point to what I want. Give me time.", date: "2026-11-02" },
    },
  };
}

export function plannerPlan(): Plan {
  return {
    ...minimalPlan(),
    planner: {
      tasks: [
        {
          title: "Breakfast, two plates",
          area: "Family",
          person: "Maya",
          backup: "Jo",
          state: "Confirmed",
          date: "2026-12-01",
          time: "08:00",
          repeat: "Daily",
          minutes: 30,
          urgent: true,
          done: "",
        },
        {
          title: "Walk Milo",
          area: "Pets",
          person: "Milo",
          backup: "Jo",
          state: "Confirmed",
          date: "2026-12-01",
          time: "08:15",
          repeat: "Daily",
          minutes: 30,
          urgent: false,
          done: "",
          alternate: "Ellis",
          topic: "day",
          learn: true,
        },
        {
          title: "Standing order to the day centre",
          area: "Finance",
          person: "Maya",
          backup: "Jo",
          state: "Asked",
          date: "2026-12-05",
          time: "09:00",
          repeat: "Monthly",
          minutes: 15,
          urgent: false,
          done: "",
          amount: 84.5,
          cost: 0,
        },
      ],
      trip: { from: "2027-01-02", to: "2027-01-09", delay: 2, away: "Jo" },
    },
  };
}

export function fullPlan(): Plan {
  return {
    ...plannerPlan(),
    circle: [
      {
        name: "Milo",
        type: "Pet",
        notes: { food: { text: "Half a scoop, twice a day.", date: "2026-11-02" } },
      },
      {
        name: "Thursday team",
        type: "Team",
        notes: { contacts: { text: "Ask Priya first.", date: "2026-11-03" } },
      },
    ],
    card: { first: "Jo 07700 900123", second: "", review: "2027-06-01" },
    check: { time: "09:30", last: "2026-12-30" },
    drills: [{ name: "Overnight cover", day: "2026-12-20", clear: false }],
    learning: true,
    offers: [
      { name: "Ellis", area: "Pets", start: "08:00", end: "10:00", when: "Weekdays", trusted: true },
    ],
  };
}

export function handover(): Plan {
  return {
    name: "Maya",
    author: "Jo",
    kind: "handover",
    type: "Person",
    notes: {
      first: { text: "Knock, then wait. Do not come straight in.", date: "2026-11-02" },
    },
    routines: ["Breakfast, two plates · 08:00 · 30 min · Daily"],
  };
}

export const ACCEPTED: Array<[string, () => unknown]> = [
  ["minimal plan", minimalPlan],
  ["plan with planner and trip", plannerPlan],
  ["plan with circle, card, check, drills, offers", fullPlan],
  ["handover with routines", handover],
  [
    "plan with every note topic",
    () => ({
      ...minimalPlan(),
      notes: Object.fromEntries(
        ["voice", "first", "morning", "food", "day", "comfort", "evening", "contacts", "safety", "boundaries", "next", "joy"].map(
          (id) => [id, { text: `Note for ${id}`, date: "2026-11-02" }],
        ),
      ),
    }),
  ],
  [
    "plan with an unassigned task and no backup",
    () => {
      const plan = plannerPlan();
      plan.planner!.tasks = [
        { ...plan.planner!.tasks[0]!, backup: "", state: "Unassigned" },
      ];
      return plan;
    },
  ],
  [
    "plan with a cleared second contact",
    () => {
      const plan = plannerPlan();
      plan.planner!.tasks[1]!.alternate = "";
      return plan;
    },
  ],
  ["plan with no trip", () => ({ ...plannerPlan(), planner: { tasks: plannerPlan().planner!.tasks, trip: null } })],
];

export const REJECTED: Array<[string, () => unknown]> = [
  ["missing notes", () => ({ name: "Maya", author: "Jo", kind: "plan" })],
  ["unknown kind", () => ({ ...minimalPlan(), kind: "export" })],
  ["empty name", () => ({ ...minimalPlan(), name: "   " })],
  ["name over 48 characters", () => ({ ...minimalPlan(), name: "M".repeat(49) })],
  ["author over 60 characters", () => ({ ...minimalPlan(), author: "J".repeat(61) })],
  ["unknown note topic", () => ({ ...minimalPlan(), notes: { nickname: { text: "x", date: "2026-11-02" } } })],
  ["note text over 1600 characters", () => ({ ...minimalPlan(), notes: { voice: { text: "x".repeat(1601), date: "2026-11-02" } } })],
  ["malformed note date", () => ({ ...minimalPlan(), notes: { voice: { text: "x", date: "02-11-2026" } } })],
  ["notes as an array", () => ({ ...minimalPlan(), notes: [] })],
  [
    "task with an unsupported duration",
    () => {
      const plan = plannerPlan();
      plan.planner!.tasks[0]!.minutes = 20 as never;
      return plan;
    },
  ],
  [
    "task with an invalid clock time",
    () => {
      const plan = plannerPlan();
      plan.planner!.tasks[0]!.time = "24:00";
      return plan;
    },
  ],
  [
    "task with a comma in the backup alias",
    () => {
      const plan = plannerPlan();
      plan.planner!.tasks[0]!.backup = "Jo, Ellis";
      return plan;
    },
  ],
  [
    "confirmed task with no backup",
    () => {
      const plan = plannerPlan();
      plan.planner!.tasks[0]!.backup = "";
      return plan;
    },
  ],
  [
    "second contact equal to the backup",
    () => {
      const plan = plannerPlan();
      plan.planner!.tasks[1]!.alternate = " jo ";
      return plan;
    },
  ],
  [
    "amount outside the Finance area",
    () => {
      const plan = plannerPlan();
      plan.planner!.tasks[0]!.amount = 10;
      return plan;
    },
  ],
  [
    "amount with three decimal places",
    () => {
      const plan = plannerPlan();
      plan.planner!.tasks[2]!.amount = 84.555;
      return plan;
    },
  ],
  [
    "negative cost",
    () => {
      const plan = plannerPlan();
      plan.planner!.tasks[2]!.cost = -1;
      return plan;
    },
  ],
  [
    "trip with an unsupported delay",
    () => {
      const plan = plannerPlan();
      plan.planner!.trip!.delay = 5;
      return plan;
    },
  ],
  [
    "trip running backwards",
    () => {
      const plan = plannerPlan();
      plan.planner!.trip = { from: "2027-01-09", to: "2027-01-02", delay: 0, away: "" };
      return plan;
    },
  ],
  [
    "trip longer than 59 days",
    () => {
      const plan = plannerPlan();
      plan.planner!.trip = { from: "2027-01-01", to: "2027-04-01", delay: 0, away: "" };
      return plan;
    },
  ],
  [
    "topic on a task whose area cannot hold it",
    () => {
      const plan = plannerPlan();
      plan.planner!.tasks[1]!.topic = "voice";
      plan.planner!.tasks[1]!.learn = true;
      return plan;
    },
  ],
  [
    "profile holding a topic its type cannot have",
    () => ({
      ...minimalPlan(),
      circle: [{ name: "Milo", type: "Pet", notes: { voice: { text: "x", date: "2026-11-02" } } }],
    }),
  ],
  [
    "profile name duplicating the main profile",
    () => ({
      ...minimalPlan(),
      circle: [{ name: " maya ", type: "Person", notes: {} }],
    }),
  ],
  [
    "two profiles with the same alias",
    () => ({
      ...minimalPlan(),
      circle: [
        { name: "Milo", type: "Pet", notes: {} },
        { name: "milo", type: "Pet", notes: {} },
      ],
    }),
  ],
  [
    "circle over 24 profiles",
    () => ({
      ...minimalPlan(),
      circle: Array.from({ length: 25 }, (_, index) => ({
        name: `Profile ${index}`,
        type: "Pet",
        notes: {},
      })),
    }),
  ],
  [
    "unknown profile type",
    () => ({ ...minimalPlan(), circle: [{ name: "Milo", type: "Animal", notes: {} }] }),
  ],
  ["non-boolean learning flag", () => ({ ...minimalPlan(), learning: "yes" })],
  ["check-in with an invalid time", () => ({ ...minimalPlan(), check: { time: "9:30", last: "" } })],
  ["card with an empty primary contact", () => ({ ...minimalPlan(), card: { first: "", second: "", review: "2027-06-01" } })],
  ["offer ending before it starts", () => ({ ...minimalPlan(), offers: [{ name: "Ellis", area: "Pets", start: "10:00", end: "08:00", when: "Daily" }] })],
  ["offer with an unknown recurrence", () => ({ ...minimalPlan(), offers: [{ name: "Ellis", area: "Pets", start: "08:00", end: "10:00", when: "Fortnightly" }] })],
  ["handover routine over 240 characters", () => ({ ...handover(), routines: ["x".repeat(241)] })],
  ["handover with an unknown type", () => ({ ...handover(), type: "Animal" })],
];
