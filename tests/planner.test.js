import { test } from "node:test";
import assert from "node:assert/strict";
import {
  draft,
  plus,
  analyse,
  calendar,
  demoPlanner,
  verifyPlanner,
  leverage,
} from "../dist/planner.js";
import { demo, blank, keys, seal, openPlan, subset } from "../dist/core.js";
const day = "2026-12-23";
const { tasks, trip } = demoPlanner(day);
const sample = { ...tasks[0], date: day };
test("daily and holiday rollups count occurrences, not rows", () => {
  const dayStats = analyse(tasks, day, day);
  assert.equal(dayStats.list.length, 6);
  assert.equal(dayStats.list.filter((x) => x.reason === "Overlap").length, 2);
  const week = analyse(tasks, trip.from, trip.to);
  assert.equal(week.covered, 16);
  assert.equal(week.gaps.length, 21);
  assert.equal(week.gaps.filter((t) => t.urgent).length, 14);
  assert.equal(analyse(tasks, trip.from, plus(trip.to, 2)).gaps.length, 28);
  assert.equal(leverage(week)[0].gain, 14);
});
test("rescheduling to a new person produces the predicted improvement", () => {
  const before = analyse(tasks, trip.from, trip.to);
  const best = leverage(before)[0];
  const changed = structuredClone(tasks);
  changed[best.i].backup = "New person";
  assert.equal(
    analyse(changed, trip.from, trip.to).covered - before.covered,
    best.gain,
  );
});
test("triple conflicts never release the two remaining overlapping tasks", () => {
  const r = analyse([sample, sample, sample], day, day);
  assert.equal(r.gaps.length, 3);
  assert.equal(leverage(r)[0].gain, 1);
});
test("names ignore case and whitespace, boundary times can touch", () => {
  const later = { ...sample, backup: " jo ", time: "08:30" };
  assert.equal(analyse([sample, later], day, day).covered, 2);
  assert.equal(
    analyse([sample, { ...later, time: "08:29" }], day, day).covered,
    0,
  );
});
test("cross-midnight bookings and saved absence windows", () => {
  const late = { ...sample, time: "23:55", repeat: "Once" };
  const after = { ...sample, time: "00:05", date: plus(day, 1) };
  assert.equal(analyse([late, after], after.date, after.date).covered, 0);
  const away = { from: day, to: day, away: "Jo" };
  const stats = analyse([sample], day, plus(day, 1), away);
  assert.equal(stats.covered, 1);
  assert.equal(stats.gaps[0].reason, "Away");
});
test("completion only affects the selected date", () => {
  assert.equal(
    analyse([{ ...sample, done: day }], day, plus(day, 1)).list.length,
    1,
  );
});
test("natural time extraction is reviewable and deterministic", () => {
  const x = draft("Walk Milo every morning at 7am", day);
  assert.equal(x.time, "07:00");
  assert.equal(x.repeat, "Daily");
  assert.equal(draft("Meeting tomorrow at 3pm", day).date, "2026-12-24");
  assert.equal(draft("Meet on Monday at 12am", day).time, "00:00");
  assert.equal(draft("Collect Mum on Monday", day).date, "2026-12-28");
  assert.equal(draft("check the mail", day).time, "");
});
test("invalid plans rejected, no unchecked dates or oversized imports", () => {
  assert.throws(() =>
    verifyPlanner({ tasks, trip: { ...trip, from: "2026-02-31" } }),
  );
  assert.throws(() =>
    verifyPlanner({ tasks, trip: { ...trip, to: plus(trip.from, 60) } }),
  );
  assert.throws(() => verifyPlanner({ tasks: [{ ...sample, backup: "" }] }));
  assert.throws(() => verifyPlanner({ tasks: Array(81).fill(sample) }));
});
test("calendar excludes names and private descriptions", () => {
  const raw = calendar(analyse(tasks, day, day).gaps);
  assert.ok(raw.includes("BEGIN:VALARM"));
  for (const id of ["Maya", "Milo", "groceries"]) assert.ok(!raw.includes(id));
  assert.ok(
    calendar([analyse(tasks, day, day).list[0]], true).includes(
      "RRULE:FREQ=DAILY",
    ),
  );
});
test("encrypted planner backups, previous guides and restricted handovers", async () => {
  const session = await keys("fictional passphrase");
  for (const plan of [
    demo(),
    { ...blank("Jo", "A"), planner: demoPlanner(day) },
    blank("Sam", "Sam"),
  ]) {
    const raw = await seal(plan, session);
    assert.equal(
      JSON.parse(raw).format,
      plan.circle
        ? "IfTomorrow-3"
        : plan.planner
          ? "IfTomorrow-2"
          : "IfTomorrow-1",
    );
    assert.deepEqual((await openPlan(raw, "fictional passphrase")).plan, plan);
  }
  const handover = subset(demo(), ["joy"]);
  assert.ok(!("planner" in handover));
  assert.ok(!JSON.stringify(handover).includes("operations call"));
});
