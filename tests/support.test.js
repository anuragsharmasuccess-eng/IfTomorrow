import { test } from "node:test";
import assert from "node:assert/strict";
import { demo } from "../dist/core.js";
import { alerts, invitation, futureGaps } from "../dist/support.js";
import { localDay } from "../dist/planner.js";
test("public supporter URL excludes query and fragment, restricted site omits URL", () => {
  const x = invitation(
    "https://example.github.io/iftomorrow/?Maya=secret#billing",
  );
  assert.equal(x.link, "https://example.github.io/iftomorrow/#support");
  assert.doesNotMatch(x.text, /Maya|secret|billing/);
  assert.equal(invitation("https://private.chatgpt.site/").link, "");
});
test("badge groups repeats and adds at most one check-in", () => {
  const p = demo(),
    day = localDay();
  p.check = { time: "10:00", last: "" };
  const initial = alerts(p, day, "09:59");
  assert.ok(initial.stats.gaps.length > initial.count);
  assert.equal(alerts(p, day, "10:00").count, initial.count + 1);
  p.check.last = day;
  assert.equal(alerts(p, day, "11:00").count, initial.count);
});
test("gap calendar leaves out sensitive fields and suppresses short lead times", () => {
  const p = demo();
  p.planner.tasks = [
    { ...p.planner.tasks[0], repeat: "Once", state: "Asked", time: "08:00" },
  ];
  const now = new Date();
  now.setHours(7, 0, 0, 0);
  const raw = futureGaps(p, now);
  assert.match(raw, /VALARM/);
  assert.doesNotMatch(raw, /Maya|Breakfast|Jo|bowl/);
  now.setMinutes(30);
  assert.equal(futureGaps(p, now), null);
});
