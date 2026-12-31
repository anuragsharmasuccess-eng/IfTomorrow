import { test } from "node:test";
import assert from "node:assert/strict";
import { demo, validate, subset } from "../dist/core.js";
import { offer, matches } from "../dist/offers.js";
import { readiness } from "../dist/resilience.js";
import { overview, breakdown } from "../dist/network.js";
test("community match checks declared hours, trust, conflicts, partial availability and absences", () => {
  const p = demo(),
    o = p.offers[0];
  assert.equal(matches(p, 1)[0].count, 7);
  o.trusted = false;
  assert.equal(matches(p, 1).length, 0);
  o.trusted = true;
  o.when = "Weekends";
  assert.equal(matches(p, 1)[0].count, 2);
  o.end = "08:30";
  assert.equal(matches(p, 1).length, 0);
  o.end = "11:00";
  o.when = "Daily";
  p.planner.trip.away = "Ellis";
  assert.equal(matches(p, 1, 7).length, 0);
  p.planner.trip.away = "";
  p.planner.tasks[4].time = "08:20";
  assert.equal(matches(p, 1).length, 0);
});
test("an exchange excludes trust and personal data, a handover excludes offers", () => {
  const p = demo();
  assert.deepEqual(validate(p).offers, p.offers);
  const record = offer({ ...p.offers[0], secret: "hidden" });
  assert.equal(record.trusted, undefined);
  assert.equal(record.secret, undefined);
  assert.equal(subset(p, ["food"]).offers, undefined);
  assert.throws(() => offer({ ...record, end: "05:00" }));
});
test("map escapes aliases and separates the example from the live weighted score", () => {
  const p = demo();
  p.planner.tasks[1].person = "<script>hello";
  assert.doesNotMatch(overview(p), /<script>/);
  const scores = readiness(p);
  assert.deepEqual(
    scores.rows.map((x) => x[1]),
    [30, 20, 15, 15, 10, 10],
  );
  assert.match(breakdown(p), /68\/100 example/);
  p.planner.tasks[1].backup = "Ellis";
  delete p.planner.tasks[1].alternate;
  assert.ok(readiness(p).score > scores.score);
});
