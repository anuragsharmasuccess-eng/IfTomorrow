import test from "node:test";
import assert from "node:assert/strict";
import {
  demo,
  blank,
  validate,
  subset,
  openPlan,
  keys,
  seal,
  search,
  topic,
  topics,
  cases,
  escapeHTML,
} from "../dist/core.js";

const source = demo();
const pass = "only a fictional test";
const session = await keys(pass);
const raw = await seal(source, session);
test("new guide starts blank", () =>
  assert.deepEqual(validate(blank("Sam", "Sam")).notes, {}));
test("all 12 topics are covered by the rehearsal scenarios", () => {
  const ids = new Set(cases.flatMap((c) => c[2]));
  assert.equal(ids.size, 12);
  for (const id of ids) assert.ok(topic(id));
  assert.equal(topics.length, 12);
});
test("lookup resolves topics, including blank sections, without generating answers", () => {
  assert.equal(search("How can I help when it is noisy?")[0], "comfort");
  assert.equal(search("What happens at bedtime?")[0], "evening");
  assert.equal(source.notes.evening, undefined);
  assert.deepEqual(search("unrelated xyz"), []);
});
test("handover excludes every omitted note, including contact details", async () => {
  const copy = subset(source, ["voice", "comfort", "unknown"]);
  const encrypted = await seal(copy, await keys("separate share phrase"));
  const { plan } = await openPlan(encrypted, "separate share phrase");
  assert.equal(plan.kind, "handover");
  assert.deepEqual(Object.keys(plan.notes), ["voice", "comfort"]);
  assert.ok(!JSON.stringify(plan).includes("contact card"));
  assert.ok(source.notes.contacts);
  await assert.rejects(openPlan(encrypted, pass));
});
test("no plaintext nickname or care text in storage", () => {
  assert.ok(!raw.includes("Maya"));
  assert.ok(!raw.includes("headphones"));
});
test("round trip and fresh nonce on repeat writes", async () => {
  assert.deepEqual((await openPlan(raw, pass)).plan, source);
  assert.notEqual(
    JSON.parse(raw).iv,
    JSON.parse(await seal(source, session)).iv,
  );
});
test("incorrect passphrase and modified bytes rejected", async () => {
  await assert.rejects(openPlan(raw, "wrong secret phrase"));
  const data = JSON.parse(raw);
  data.data = (data.data[0] === "A" ? "B" : "A") + data.data.slice(1);
  await assert.rejects(openPlan(JSON.stringify(data), pass));
});
test("unsupported versions, oversized data, invalid keys and malformed records rejected", async () => {
  await assert.rejects(openPlan('{"format":"new"}', pass));
  await assert.rejects(openPlan("x".repeat(250001), pass));
  await assert.rejects(keys("short"));
  assert.throws(() =>
    validate({ ...source, notes: { hidden: { text: "test" } } }),
  );
  assert.throws(() => validate({ ...source, name: "x".repeat(49) }));
});
test("HTML in a note is rendered as text", () => {
  assert.equal(
    escapeHTML('<button id="a">&'),
    "&lt;button id=&quot;a&quot;&gt;&amp;",
  );
});
