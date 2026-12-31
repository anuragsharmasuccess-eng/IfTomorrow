/**
 * Planner editing tests.
 *
 * The important ones are about cover and about the envelope version. Cover,
 * because `Confirmed` is the only state the whole product treats as a morning
 * being covered. Envelope version, because a planner that is defined but empty
 * silently stops older clients opening a plan they could read before.
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { minimalPlan, plannerPlan } from "./fixtures.js";
import { legacyCore } from "./legacy.js";
import { detectFormat } from "../src/envelope.js";
import { EditRejected } from "../src/edit.js";
import {
  DELAYS,
  MAX_TRIP_DAYS,
  addTask,
  blankTask,
  markDone,
  removeTask,
  setCheckIn,
  setCover,
  setTrip,
  summarise,
  updateTask,
  type TaskDraft,
} from "../src/planner.js";
import { addDays, type Plan } from "../src/schema.js";

function breakfast(): TaskDraft {
  return {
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
  };
}

describe("adding routines", () => {
  it("creates the planner on the first routine", () => {
    const plan = addTask(minimalPlan(), breakfast());
    assert.equal(plan.planner!.tasks.length, 1);
    assert.equal(plan.planner!.trip, null);
  });

  it("leaves the original plan untouched", () => {
    const before = minimalPlan();
    const snapshot = JSON.stringify(before);
    addTask(before, breakfast());
    assert.equal(JSON.stringify(before), snapshot);
  });

  it("produces a routine 0.8.0 accepts", () => {
    const plan = addTask(minimalPlan(), breakfast());
    assert.doesNotThrow(() => legacyCore.validate(plan));
  });

  it("omits optional fields rather than storing empty values", () => {
    const plan = addTask(minimalPlan(), { ...breakfast(), alternate: "   " });
    const task = plan.planner!.tasks[0]!;
    assert.equal("alternate" in task, false, "a cleared second contact must not persist");
    assert.equal("topic" in task, false);
    assert.equal("instruction" in task, false);
  });

  it("stores a second contact when one is given", () => {
    const plan = addTask(minimalPlan(), { ...breakfast(), alternate: "Ellis" });
    assert.equal(plan.planner!.tasks[0]!.alternate, "Ellis");
  });

  it("pairs a topic with its learning flag, because 0.8.0 requires both", () => {
    const plan = addTask(minimalPlan(), { ...breakfast(), topic: "food" });
    assert.equal(plan.planner!.tasks[0]!.topic, "food");
    assert.equal(plan.planner!.tasks[0]!.learn, false);
    assert.doesNotThrow(() => legacyCore.validate(plan));
  });

  it("refuses a topic the routine's area cannot hold", () => {
    assert.throws(
      () => addTask(minimalPlan(), { ...breakfast(), area: "Pets", person: "Milo", topic: "voice" }),
      /Invalid task relationship/,
    );
  });

  it("refuses an amount outside the Finance area", () => {
    assert.throws(() => addTask(minimalPlan(), { ...breakfast(), amount: 10 }), /Invalid amount/);
  });

  it("accepts an amount on a Finance routine", () => {
    const plan = addTask(minimalPlan(), {
      ...breakfast(),
      area: "Finance",
      title: "Standing order",
      amount: 84.5,
    });
    assert.equal(plan.planner!.tasks[0]!.amount, 84.5);
  });

  it("refuses more than 80 routines", () => {
    let plan: Plan = minimalPlan();
    for (let index = 0; index < 80; index += 1) {
      plan = addTask(plan, { ...breakfast(), title: `Routine ${index}` });
    }
    assert.throws(() => addTask(plan, breakfast()), /maximum of 80 routines/);
  });

  it("refuses a confirmed routine with nobody named", () => {
    assert.throws(
      () => addTask(minimalPlan(), { ...breakfast(), backup: "" }),
      /Invalid responsibility/,
    );
  });

  it("refuses a comma in an alias, which 0.8.0 uses as a separator", () => {
    assert.throws(
      () => addTask(minimalPlan(), { ...breakfast(), backup: "Jo, Ellis" }),
      /Invalid responsibility/,
    );
  });
});

describe("changing and removing routines", () => {
  it("replaces a routine in place", () => {
    const plan = updateTask(plannerPlan(), 0, { ...breakfast(), time: "08:30" });
    assert.equal(plan.planner!.tasks[0]!.time, "08:30");
    assert.equal(plan.planner!.tasks.length, plannerPlan().planner!.tasks.length);
  });

  it("removes one routine and leaves the rest in order", () => {
    const before = plannerPlan().planner!.tasks.map((task) => task.title);
    const plan = removeTask(plannerPlan(), 1);
    assert.deepEqual(
      plan.planner!.tasks.map((task) => task.title),
      [before[0], before[2]],
    );
  });

  it("refuses an index that is not there", () => {
    assert.throws(() => removeTask(plannerPlan(), 9), /No routine at position 9/);
    assert.throws(() => removeTask(plannerPlan(), -1), EditRejected);
    assert.throws(() => updateTask(minimalPlan(), 0, breakfast()), /No routine at position 0/);
  });

  it("records that a routine was done", () => {
    const plan = markDone(plannerPlan(), 0, "2026-12-30");
    assert.equal(plan.planner!.tasks[0]!.done, "2026-12-30");
  });
});

describe("cover", () => {
  it("records a confirmed helper", () => {
    const plan = setCover(plannerPlan(), 0, "Confirmed", "Ellis");
    assert.equal(plan.planner!.tasks[0]!.backup, "Ellis");
    assert.equal(plan.planner!.tasks[0]!.state, "Confirmed");
  });

  it("forces the state back to Unassigned when the helper is cleared", () => {
    // A confirmed routine with nobody named would read as covered while nobody
    // had agreed to it.
    const plan = setCover(plannerPlan(), 0, "Confirmed", "   ");
    assert.equal(plan.planner!.tasks[0]!.state, "Unassigned");
    assert.doesNotThrow(() => legacyCore.validate(plan));
  });

  it("counts only confirmed routines as covered", () => {
    const asked = setCover(plannerPlan(), 0, "Asked", "Ellis");
    assert.equal(summarise(asked).uncovered, summarise(plannerPlan()).uncovered + 1);
  });

  it("reports uncovered high-priority routines separately", () => {
    const plan = setCover(plannerPlan(), 0, "Declined", "Ellis");
    const summary = summarise(plan);
    assert.equal(summary.criticalUncovered >= 1, true);
    assert.equal(summary.routines, 3);
  });
});

describe("trips", () => {
  it("saves inclusive dates and a delay", () => {
    const plan = setTrip(minimalPlan(), { from: "2027-01-02", to: "2027-01-09", delay: 2 });
    assert.deepEqual(plan.planner!.trip, {
      from: "2027-01-02",
      to: "2027-01-09",
      delay: 2,
      away: "",
    });
  });

  it("accepts every delay 0.8.0 accepts, and nothing else", () => {
    for (const delay of DELAYS) {
      assert.doesNotThrow(() =>
        setTrip(minimalPlan(), { from: "2027-01-02", to: "2027-01-09", delay }),
      );
    }
    assert.throws(
      () =>
        setTrip(minimalPlan(), {
          from: "2027-01-02",
          to: "2027-01-09",
          delay: 5 as (typeof DELAYS)[number],
        }),
      /Invalid time away/,
    );
  });

  it("refuses a trip that ends before it begins", () => {
    assert.throws(
      () => setTrip(minimalPlan(), { from: "2027-01-09", to: "2027-01-02", delay: 0 }),
      /cannot end before it begins/,
    );
  });

  it(`refuses a trip longer than ${MAX_TRIP_DAYS} days`, () => {
    const from = "2027-01-01";
    assert.doesNotThrow(() => setTrip(minimalPlan(), { from, to: addDays(from, MAX_TRIP_DAYS), delay: 0 }));
    assert.throws(
      () => setTrip(minimalPlan(), { from, to: addDays(from, MAX_TRIP_DAYS + 1), delay: 0 }),
      /Invalid time away/,
    );
  });

  it("clears the trip without touching the routines", () => {
    const plan = setTrip(plannerPlan(), null);
    assert.equal(plan.planner!.trip, null);
    assert.equal(plan.planner!.tasks.length, 3);
  });
});

describe("check-ins", () => {
  it("saves a time", () => {
    const plan = setCheckIn(minimalPlan(), { time: "09:30", last: "" });
    assert.deepEqual(plan.check, { time: "09:30", last: "" });
  });

  it("refuses a malformed time", () => {
    assert.throws(() => setCheckIn(minimalPlan(), { time: "9:30", last: "" }), /Invalid check-in/);
    assert.throws(() => setCheckIn(minimalPlan(), { time: "24:00", last: "" }), /Invalid check-in/);
  });

  it("clears the check-in", () => {
    const plan = setCheckIn(setCheckIn(minimalPlan(), { time: "09:30", last: "" }), null);
    assert.equal("check" in plan, false);
  });
});

describe("the envelope version follows what the plan actually holds", () => {
  it("stays at version 1 with no planner", () => {
    assert.equal(detectFormat(minimalPlan()), "IfTomorrow-1");
  });

  it("reaches version 2 when a routine is added", () => {
    assert.equal(detectFormat(addTask(minimalPlan(), breakfast())), "IfTomorrow-2");
  });

  it("returns to version 1 when the last routine is removed", () => {
    // An empty planner is still defined, so leaving it behind would pin the
    // plan at version 2 and stop the oldest clients opening it.
    const added = addTask(minimalPlan(), breakfast());
    const removed = removeTask(added, 0);
    assert.equal(removed.planner, undefined);
    assert.equal(detectFormat(removed), "IfTomorrow-1");
  });

  it("keeps the planner when a trip remains after the last routine goes", () => {
    const withBoth = setTrip(addTask(minimalPlan(), breakfast()), {
      from: "2027-01-02",
      to: "2027-01-09",
      delay: 0,
    });
    const removed = removeTask(withBoth, 0);
    assert.notEqual(removed.planner, undefined);
    assert.equal(removed.planner!.trip!.from, "2027-01-02");
  });

  it("returns to version 1 when the trip is cleared and no routines remain", () => {
    const withTrip = setTrip(minimalPlan(), { from: "2027-01-02", to: "2027-01-09", delay: 0 });
    assert.equal(detectFormat(withTrip), "IfTomorrow-2");
    assert.equal(detectFormat(setTrip(withTrip, null)), "IfTomorrow-1");
  });

  it("reaches version 3 only when a second contact or topic is used", () => {
    assert.equal(
      detectFormat(addTask(minimalPlan(), { ...breakfast(), alternate: "Ellis" })),
      "IfTomorrow-3",
    );
    assert.equal(
      detectFormat(addTask(minimalPlan(), { ...breakfast(), topic: "food" })),
      "IfTomorrow-3",
    );
  });

  it("stays at version 1 after a rejected add", () => {
    const plan = minimalPlan();
    assert.throws(() => addTask(plan, { ...breakfast(), backup: "" }));
    assert.equal(plan.planner, undefined);
    assert.equal(detectFormat(plan), "IfTomorrow-1");
  });
});

describe("a rejected planner edit changes nothing", () => {
  const rejections: Array<[string, (plan: Plan) => unknown]> = [
    ["an unconfirmable routine", (plan) => addTask(plan, { ...breakfast(), backup: "" })],
    ["a bad index", (plan) => removeTask(plan, 99)],
    ["a backwards trip", (plan) => setTrip(plan, { from: "2027-02-01", to: "2027-01-01", delay: 0 })],
    ["a malformed check-in", (plan) => setCheckIn(plan, { time: "99:99", last: "" })],
    ["an amount outside Finance", (plan) => addTask(plan, { ...breakfast(), amount: 1 })],
  ];

  for (const [name, attempt] of rejections) {
    it(`leaves the plan untouched after ${name}`, () => {
      const plan = plannerPlan();
      const snapshot = JSON.stringify(plan);
      assert.throws(() => attempt(plan));
      assert.equal(JSON.stringify(plan), snapshot);
    });
  }
});

describe("a blank routine", () => {
  it("starts unassigned, so nothing reads as covered before anyone agrees", () => {
    const draft = blankTask(new Date("2026-12-31T10:00:00Z"));
    assert.equal(draft.state, "Unassigned");
    assert.equal(draft.backup, "");
    assert.equal(draft.date, "2026-12-31");
  });

  it("is not valid until it is filled in", () => {
    assert.throws(() => addTask(minimalPlan(), blankTask()), /Invalid responsibility/);
  });
});

describe("every planner edit produces a plan 0.8.0 can open", () => {
  it("holds across a sequence of edits", () => {
    let plan: Plan = minimalPlan();
    plan = addTask(plan, breakfast());
    plan = addTask(plan, { ...breakfast(), title: "Walk Milo", area: "Pets", person: "Milo", time: "08:15" });
    plan = setCover(plan, 1, "Asked", "Ellis");
    plan = markDone(plan, 0, "2026-12-30");
    plan = setTrip(plan, { from: "2027-01-02", to: "2027-01-09", delay: 3, away: "Jo" });
    plan = setCheckIn(plan, { time: "09:30", last: "" });
    assert.doesNotThrow(() => legacyCore.validate(plan));
    plan = removeTask(plan, 0);
    plan = setTrip(plan, null);
    assert.doesNotThrow(() => legacyCore.validate(plan));
    assert.equal(plan.planner!.tasks.length, 1);
  });
});
