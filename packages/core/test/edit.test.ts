/**
 * Editing tests.
 *
 * Two things are being pinned down. First, that the port agrees with how 0.8.0
 * records an answer, so a plan edited in either edition looks the same. Second,
 * that a rejected edit changes nothing at all — a half-applied edit would leave
 * a stored plan the validator refuses to open, with no recovery path.
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { fullPlan, minimalPlan, plannerPlan } from "./fixtures.js";
import { legacyCore } from "./legacy.js";
import {
  EditRejected,
  addProfile,
  clearNote,
  createPlan,
  progressFor,
  removeProfile,
  setAuthor,
  today,
  writeNote,
} from "../src/edit.js";
import { detectFormat } from "../src/envelope.js";
import { buildHandover } from "../src/handover.js";
import { ONTOLOGY, TOPIC_IDS, type Plan } from "../src/schema.js";

const STAMP = "2026-12-31";

describe("today", () => {
  it("matches the 0.8.0 stamp, in UTC", () => {
    const now = new Date("2026-12-31T23:30:00Z");
    assert.equal(today(now), "2026-12-31");
    assert.equal(today(now), now.toISOString().slice(0, 10));
  });

  it("does not drift with the local clock", () => {
    // 00:30 UTC on the 1st is still the 1st, whatever the device's zone says.
    assert.equal(today(new Date("2027-01-01T00:30:00Z")), "2027-01-01");
  });
});

describe("creating a plan", () => {
  it("starts with no answers", () => {
    const plan = createPlan({ name: "Maya", author: "Jo" });
    assert.deepEqual(plan.notes, {});
    assert.equal(plan.kind, "plan");
  });

  it("matches the plan 0.8.0 would create", () => {
    const ported = createPlan({ name: "Maya", author: "Jo" });
    const legacy = legacyCore.validate({ name: "Maya", author: "Jo", kind: "plan", notes: {} });
    assert.deepStrictEqual(JSON.parse(JSON.stringify(ported)), JSON.parse(JSON.stringify(legacy)));
  });

  it("refuses a blank or overlong name", () => {
    assert.throws(() => createPlan({ name: "  ", author: "Jo" }), EditRejected);
    assert.throws(() => createPlan({ name: "M".repeat(49), author: "Jo" }), EditRejected);
    assert.throws(() => createPlan({ name: "Maya", author: "" }), EditRejected);
  });
});

describe("writing one answer at a time", () => {
  it("records the answer with the date it was written", () => {
    const plan = writeNote(createPlan({ name: "Maya", author: "Jo" }), {
      profile: "Maya",
      topic: "voice",
      text: "I point to what I want. Give me time.",
      date: STAMP,
    });
    assert.deepEqual(plan.notes.voice, {
      text: "I point to what I want. Give me time.",
      date: STAMP,
    });
  });

  it("leaves the original plan untouched", () => {
    const before = createPlan({ name: "Maya", author: "Jo" });
    const snapshot = JSON.stringify(before);
    writeNote(before, { profile: "Maya", topic: "voice", text: "Something", date: STAMP });
    assert.equal(JSON.stringify(before), snapshot);
  });

  it("records the same thing 0.8.0 would", () => {
    const ported = writeNote(createPlan({ name: "Maya", author: "Jo" }), {
      profile: "Maya",
      topic: "voice",
      text: "I point to what I want.",
      date: STAMP,
    });
    const legacy = legacyCore.validate({
      name: "Maya",
      author: "Jo",
      kind: "plan",
      notes: { voice: { text: "I point to what I want.", date: STAMP } },
    });
    assert.deepStrictEqual(JSON.parse(JSON.stringify(ported)), JSON.parse(JSON.stringify(legacy)));
  });

  it("replaces an existing answer and restamps it", () => {
    const first = writeNote(minimalPlan(), {
      profile: "Maya",
      topic: "voice",
      text: "First attempt",
      date: "2026-11-02",
    });
    const second = writeNote(first, {
      profile: "Maya",
      topic: "voice",
      text: "Clearer wording",
      date: STAMP,
    });
    assert.equal(second.notes.voice!.text, "Clearer wording");
    assert.equal(second.notes.voice!.date, STAMP);
  });

  it("clears an answer when the text is empty", () => {
    const cleared = clearNote(minimalPlan(), "Maya", "voice");
    assert.equal("voice" in cleared.notes, false);
  });

  it("treats whitespace as clearing, not as an answer", () => {
    const cleared = writeNote(minimalPlan(), { profile: "Maya", topic: "voice", text: "   " });
    assert.equal("voice" in cleared.notes, false);
  });

  it("matches a profile by normalised alias", () => {
    const plan = writeNote(minimalPlan(), {
      profile: "  MAYA  ",
      topic: "joy",
      text: "The garden",
      date: STAMP,
    });
    assert.equal(plan.notes.joy!.text, "The garden");
    assert.equal(plan.circle, undefined, "no circle entry should be created");
  });

  it("refuses an answer over the length limit", () => {
    assert.throws(
      () => writeNote(minimalPlan(), { profile: "Maya", topic: "voice", text: "x".repeat(1601) }),
      /up to 1600 characters/,
    );
  });

  it("refuses an unknown topic", () => {
    assert.throws(
      () =>
        writeNote(minimalPlan(), {
          profile: "Maya",
          topic: "door_code" as never,
          text: "4821",
        }),
      /Unknown topic/,
    );
  });

  it("refuses to edit a handover", () => {
    const handover = buildHandover(fullPlan(), { profile: "Maya", topics: ["voice"] });
    assert.throws(
      () => writeNote(handover, { profile: "Maya", topic: "voice", text: "Changed" }),
      /read-only/,
    );
  });
});

describe("answers on other profiles", () => {
  it("creates the profile on its first answer", () => {
    const plan = writeNote(minimalPlan(), {
      profile: "Milo",
      type: "Pet",
      topic: "food",
      text: "Half a scoop, twice a day.",
      date: STAMP,
    });
    assert.equal(plan.circle!.length, 1);
    assert.equal(plan.circle![0]!.name, "Milo");
    assert.equal(plan.circle![0]!.type, "Pet");
    assert.equal(plan.circle![0]!.notes.food!.text, "Half a scoop, twice a day.");
  });

  it("writes into an existing profile rather than adding a second", () => {
    const once = writeNote(minimalPlan(), {
      profile: "Milo",
      type: "Pet",
      topic: "food",
      text: "Half a scoop.",
      date: STAMP,
    });
    const twice = writeNote(once, {
      profile: "milo",
      topic: "day",
      text: "Two walks.",
      date: STAMP,
    });
    assert.equal(twice.circle!.length, 1);
    assert.deepEqual(Object.keys(twice.circle![0]!.notes).sort(), ["day", "food"]);
  });

  it("requires a type for a profile that does not exist yet", () => {
    assert.throws(
      () => writeNote(minimalPlan(), { profile: "Milo", topic: "food", text: "Half a scoop." }),
      /profile type is required/,
    );
  });

  it("does not create an empty profile when clearing an answer it never had", () => {
    const plan = writeNote(minimalPlan(), { profile: "Milo", topic: "food", text: "" });
    assert.equal(plan.circle, undefined);
  });

  it("refuses a topic the profile type cannot hold", () => {
    assert.throws(
      () =>
        writeNote(minimalPlan(), {
          profile: "Milo",
          type: "Pet",
          topic: "voice",
          text: "Not applicable to a dog",
        }),
      /has no "voice" question/,
    );
  });

  it("refuses a twenty-fifth profile", () => {
    let plan: Plan = minimalPlan();
    for (let index = 0; index < 24; index += 1) {
      plan = addProfile(plan, { name: `Profile ${index}`, type: "Pet" });
    }
    assert.equal(plan.circle!.length, 24);
    assert.throws(() => addProfile(plan, { name: "One too many", type: "Pet" }), /maximum of 24/);
    assert.throws(
      () => writeNote(plan, { profile: "Also too many", type: "Pet", topic: "food", text: "x" }),
      /maximum of 24/,
    );
  });
});

describe("adding and removing profiles", () => {
  it("adds a profile with no answers", () => {
    const plan = addProfile(minimalPlan(), { name: "Milo", type: "Pet" });
    assert.deepEqual(plan.circle![0]!.notes, {});
  });

  it("refuses a duplicate alias", () => {
    const plan = addProfile(minimalPlan(), { name: "Milo", type: "Pet" });
    assert.throws(() => addProfile(plan, { name: " milo ", type: "Pet" }), /already in this circle/);
  });

  it("refuses to shadow the plan's own profile", () => {
    assert.throws(
      () => addProfile(minimalPlan(), { name: "maya", type: "Person" }),
      /already the plan's own profile/,
    );
  });

  it("removes a profile and its answers", () => {
    const plan = writeNote(minimalPlan(), {
      profile: "Milo",
      type: "Pet",
      topic: "food",
      text: "Half a scoop.",
      date: STAMP,
    });
    const { plan: without } = removeProfile(plan, "Milo");
    assert.equal(without.circle, undefined);
    assert.equal(JSON.stringify(without).includes("Half a scoop"), false);
  });

  it("leaves routines alone and reports what still depends on the profile", () => {
    const plan = plannerPlan();
    const withMilo = addProfile(plan, { name: "Milo", type: "Pet" });
    const { plan: without, routinesLeft } = removeProfile(withMilo, "Milo");
    assert.deepEqual(routinesLeft, ["Walk Milo"]);
    assert.equal(
      without.planner!.tasks.length,
      plan.planner!.tasks.length,
      "deleting a guide must not delete a commitment somebody still depends on",
    );
  });

  it("refuses to remove the plan's own profile", () => {
    assert.throws(() => removeProfile(minimalPlan(), "Maya"), /cannot be removed/);
  });

  it("refuses to remove a profile that is not there", () => {
    assert.throws(() => removeProfile(minimalPlan(), "Nobody"), /No profile named/);
  });
});

describe("the writer's name", () => {
  it("is set across the plan", () => {
    assert.equal(setAuthor(minimalPlan(), "Jo and Sam").author, "Jo and Sam");
  });

  it("refuses an empty name", () => {
    assert.throws(() => setAuthor(minimalPlan(), " "), EditRejected);
  });
});

describe("a rejected edit changes nothing", () => {
  const rejections: Array<[string, (plan: Plan) => unknown]> = [
    ["an overlong answer", (plan) => writeNote(plan, { profile: "Maya", topic: "voice", text: "x".repeat(1601) })],
    ["an unknown topic", (plan) => writeNote(plan, { profile: "Maya", topic: "nope" as never, text: "x" })],
    ["a topic the type cannot hold", (plan) => writeNote(plan, { profile: "Milo", type: "Pet", topic: "voice", text: "x" })],
    ["a duplicate profile", (plan) => addProfile(plan, { name: "maya", type: "Person" })],
    ["removing the main profile", (plan) => removeProfile(plan, "Maya")],
    ["an empty writer name", (plan) => setAuthor(plan, "")],
  ];

  for (const [name, attempt] of rejections) {
    it(`leaves the plan untouched after ${name}`, () => {
      const plan = fullPlan();
      const snapshot = JSON.stringify(plan);
      assert.throws(() => attempt(plan));
      assert.equal(JSON.stringify(plan), snapshot);
    });
  }
});

describe("every edit produces a plan 0.8.0 can open", () => {
  it("holds across a sequence of edits", () => {
    let plan = createPlan({ name: "Maya", author: "Jo" });
    for (const topic of TOPIC_IDS) {
      plan = writeNote(plan, { profile: "Maya", topic, text: `Answer about ${topic}`, date: STAMP });
      assert.doesNotThrow(() => legacyCore.validate(plan), `after writing ${topic}`);
    }
    plan = addProfile(plan, { name: "Milo", type: "Pet" });
    for (const topic of ONTOLOGY.Pet) {
      plan = writeNote(plan, { profile: "Milo", topic, text: `Milo: ${topic}`, date: STAMP });
      assert.doesNotThrow(() => legacyCore.validate(plan), `after writing Milo's ${topic}`);
    }
    plan = setAuthor(plan, "Jo and Sam");
    assert.doesNotThrow(() => legacyCore.validate(plan));
    assert.equal(Object.keys(plan.notes).length, 12);
    assert.equal(Object.keys(plan.circle![0]!.notes).length, ONTOLOGY.Pet.length);
  });
});

describe("progress", () => {
  it("counts answers against the topics a profile type can hold", () => {
    const pet = progressFor({ name: "Milo", type: "Pet", notes: {} });
    assert.equal(pet.total, ONTOLOGY.Pet.length);
    assert.equal(pet.answered, 0);
    assert.deepEqual(pet.remaining, [...ONTOLOGY.Pet]);
  });

  it("lists what is left in canonical order", () => {
    const plan = minimalPlan();
    const progress = progressFor({ name: plan.name, type: "Person", notes: plan.notes });
    assert.equal(progress.answered, 1);
    assert.equal(progress.total, 12);
    assert.equal(progress.remaining.includes("voice"), false);
    assert.deepEqual(
      progress.remaining,
      TOPIC_IDS.filter((topic) => topic !== "voice"),
    );
  });
});

describe("editing never raises the envelope version by accident", () => {
  it("keeps a plain guide readable by the oldest clients", () => {
    const plan = writeNote(createPlan({ name: "Maya", author: "Jo" }), {
      profile: "Maya",
      topic: "voice",
      text: "Give me time.",
      date: STAMP,
    });
    assert.equal(detectFormat(plan), "IfTomorrow-1");
  });

  it("stays at version 1 after clearing an answer on a profile that has none", () => {
    // An empty `circle` array is defined, so it would push the envelope to
    // version 3 and stop older clients opening a plan they could read before.
    const plan = writeNote(minimalPlan(), { profile: "Milo", topic: "food", text: "" });
    assert.equal(plan.circle, undefined);
    assert.equal(detectFormat(plan), "IfTomorrow-1");
  });

  it("stays at version 1 after a rejected profile add", () => {
    const plan = minimalPlan();
    assert.throws(() => addProfile(plan, { name: "maya", type: "Person" }));
    assert.equal(detectFormat(plan), "IfTomorrow-1");
  });

  it("stays at version 1 after removing the last profile", () => {
    const withMilo = addProfile(minimalPlan(), { name: "Milo", type: "Pet" });
    assert.equal(detectFormat(withMilo), "IfTomorrow-3");
    const { plan } = removeProfile(withMilo, "Milo");
    assert.equal(plan.circle, undefined);
    assert.equal(detectFormat(plan), "IfTomorrow-1");
  });

  it("only reaches version 3 when a profile is actually added", () => {
    const plan = writeNote(minimalPlan(), {
      profile: "Milo",
      type: "Pet",
      topic: "food",
      text: "Half a scoop.",
      date: STAMP,
    });
    assert.equal(detectFormat(plan), "IfTomorrow-3");
  });
});
