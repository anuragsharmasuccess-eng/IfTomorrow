import test from "node:test";
import assert from "node:assert/strict";
import { demo, validate, seal, openPlan, keys, subset } from "../dist/core.js";
import { buildGraph, train, people } from "../dist/ontology.js";

test("one graph distinguishes instructions from conflicting cover", () => {
  const { nodes, edges } = buildGraph(demo());
  assert.equal(nodes.length, 11);
  assert.equal(nodes[0].missing.length, 0);
  assert.equal(nodes[0].gaps.length, 7);
  assert.ok(nodes[1].missing.includes("day"));
  assert.ok(
    edges.some(
      ([s, r, t]) => s === "task:0" && r === "needs" && t === "note:0:food",
    ),
  );
  assert.ok(
    edges.some(
      ([s, r, t]) =>
        s === "task:0" && r === "fallbackContact" && t === "helper:sam",
    ),
  );
});
test("a declined offer cannot become confirmed via the fallback", () => {
  const p = demo();
  p.planner.tasks[0].state = "Declined";
  assert.equal(buildGraph(p).nodes[0].gaps[0].reason, "Declined");
});
test("local classifier reacts to new labels, corrections, pause and deletion", () => {
  const p = demo();
  const score = () => train(p).predict("blue lantern", "Person")?.topic;
  assert.equal(score(), undefined);
  const task = p.planner.tasks[0];
  task.title = "blue lantern";
  task.learn = false;
  assert.equal(score(), undefined);
  task.learn = true;
  assert.equal(score(), "food");
  task.topic = "comfort";
  assert.equal(score(), "comfort");
  assert.equal(train(p).predict("blue lantern", "Team"), null);
  p.learning = false;
  assert.equal(score(), undefined);
  p.learning = true;
  p.planner.tasks.shift();
  assert.equal(score(), undefined);
});
test("profiles reject duplicates and invalid entity to topic links", () => {
  const p = demo();
  p.circle[1].name = " MAYA ";
  assert.throws(() => validate(p));
  const q = demo();
  q.planner.tasks[1].topic = "voice";
  assert.throws(() => validate(q));
});
test("handovers only preserve permitted profile data and selected routines", async () => {
  const p = demo();
  p.card = { first: "Private number", second: "", review: "2026-12-23" };
  const k = await keys("sample test passphrase");
  const full = await openPlan(await seal(p, k), "sample test passphrase");
  assert.deepEqual(full.plan, p);
  const pet = people(p)[1];
  const copy = subset({ ...pet, author: p.author }, ["food"]);
  copy.routines = ["Walk Milo at 08:15"];
  const { plan } = await openPlan(
    await seal(copy, k),
    "sample test passphrase",
  );
  assert.equal(plan.type, "Pet");
  assert.deepEqual(Object.keys(plan.notes), ["food"]);
  assert.deepEqual(plan.routines, copy.routines);
  for (const key of ["planner", "learning", "card", "circle"])
    assert.equal(plan[key], undefined);
  assert.ok(!JSON.stringify(plan).includes("yellow bowl"));
});
