import test from "node:test";
import assert from "node:assert/strict";
import { demo, validate, subset } from "../dist/core.js";
import { analyse, verifyPlanner } from "../dist/planner.js";
import { projection, readiness, handover } from "../dist/resilience.js";
const render = (plan, kind) =>
  handover(
    plan,
    kind,
    () => "",
    (s) => s,
  );
test("monthly finance dates clamp to February and return to 31 March", () => {
  const t = { ...demo().planner.tasks.at(-1), date: "2028-01-31" };
  const p = verifyPlanner({ tasks: [t] });
  assert.deepEqual(
    analyse(p.tasks, t.date, "2028-03-31").list.map((x) => x.day),
    [t.date, "2028-02-29", "2028-03-31"],
  );
  assert.throws(() => verifyPlanner({ tasks: [{ ...t, amount: -12 }] }));
});
test("fixing one conflict restores two daily commitments and reduces seven-day gaps", () => {
  const tasks = demo().planner.tasks;
  const initial = projection(tasks, 7);
  tasks[1].backup = "Ellis";
  delete tasks[1].alternate;
  assert.equal(initial.gaps.length - projection(tasks, 7).gaps.length, 14);
});
test("finance drafts stay scoped and rebuild on edits", () => {
  const p = demo(),
    bill = p.planner.tasks.at(-1);
  bill.amount = 500.12;
  bill.instruction = "Review <current> notice";
  const view = render(validate(p), "finance");
  assert.match(view, /500.12/);
  assert.match(view, /&lt;current&gt;/);
  assert.doesNotMatch(view, /Milo|deputy to chair/);
  assert.match(render(p, "legacy"), /deputy to chair/);
  assert.doesNotMatch(JSON.stringify(subset(p, ["voice"])), /current|500.12/);
});
test("rehearsals age out of readiness and do not enter handover files", () => {
  const p = demo();
  p.drills = [{ name: p.name, day: "2026-11-01", clear: true }];
  assert.equal(readiness(validate(p), "2026-11-02").rows[4][2], 1);
  assert.equal(readiness(p, "2027-05-01").rows[4][2], 0);
  assert.equal(subset(p, ["voice"]).drills, undefined);
});
