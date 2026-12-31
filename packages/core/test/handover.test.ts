/**
 * Handover tests.
 *
 * Two kinds here. The differential tests prove the port agrees with 0.8.0. The
 * leak tests prove the thing that actually matters: that nothing reaches a
 * recipient which was not explicitly approved for them.
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { fullPlan, plannerPlan } from "./fixtures.js";
import { legacyCore, legacyOntology } from "./legacy.js";
import {
  FORBIDDEN_IN_HANDOVER,
  HandoverRejected,
  buildHandover,
  findProfile,
  previewHandover,
  profiles,
  routineSummaries,
} from "../src/handover.js";
import { ONTOLOGY, TOPIC_IDS, type Plan, type TopicId } from "../src/schema.js";

/** A plan with notes on every topic, so omissions are never a false positive. */
function richPlan(): Plan {
  const plan = fullPlan();
  plan.notes = Object.fromEntries(
    TOPIC_IDS.map((id) => [id, { text: `Answer about ${id}`, date: "2026-11-02" }]),
  );
  return plan;
}

describe("profiles", () => {
  it("lists the plan's own profile first, as a Person", () => {
    const list = profiles(richPlan());
    assert.equal(list[0]!.name, "Maya");
    assert.equal(list[0]!.type, "Person");
  });

  it("includes circle members", () => {
    const names = profiles(richPlan()).map((entry) => entry.name);
    assert.ok(names.includes("Milo"));
    assert.ok(names.includes("Thursday team"));
  });

  it("includes someone who appears only as the subject of a routine", () => {
    const plan = plannerPlan();
    plan.planner!.tasks[0]!.person = "Grandad";
    const found = findProfile(plan, "Grandad");
    assert.ok(found);
    assert.equal(found!.type, "Person", "a Family routine implies a Person");
    assert.deepEqual(found!.notes, {}, "with no notes written yet");
  });

  it("matches a profile by normalised alias", () => {
    assert.ok(findProfile(richPlan(), "  MAYA  "));
    assert.equal(findProfile(richPlan(), "Nobody"), null);
  });

  it("agrees with the 0.8.0 profile list", () => {
    const plan = richPlan();
    assert.deepEqual(
      profiles(plan).map((entry) => ({ name: entry.name, type: entry.type })),
      legacyOntology.people(plan).map((entry) => ({ name: entry.name, type: entry.type })),
    );
  });

  it("agrees with 0.8.0 on a routine-only profile", () => {
    const plan = plannerPlan();
    plan.planner!.tasks[0]!.person = "Grandad";
    assert.deepEqual(
      profiles(plan).map((entry) => ({ name: entry.name, type: entry.type })),
      legacyOntology.people(plan).map((entry) => ({ name: entry.name, type: entry.type })),
    );
  });
});

describe("routine summaries", () => {
  it("formats exactly as 0.8.0 does", () => {
    const summaries = routineSummaries(richPlan(), "Maya");
    assert.ok(
      summaries.includes("Breakfast, two plates · 08:00 · 30 min · Daily from 2026-12-01"),
      summaries.join(" | "),
    );
  });

  it("only returns routines whose subject is this profile", () => {
    const plan = richPlan();
    assert.deepEqual(routineSummaries(plan, "Milo"), [
      "Walk Milo · 08:15 · 30 min · Daily from 2026-12-01",
    ]);
  });

  it("omits the backup, the second contact and the state", () => {
    const summary = routineSummaries(richPlan(), "Milo")[0]!;
    assert.equal(summary.includes("Jo"), false, "the backup must not appear");
    assert.equal(summary.includes("Ellis"), false, "the second contact must not appear");
    assert.equal(summary.includes("Confirmed"), false, "the state must not appear");
  });

  it("returns nothing for a profile with no routines", () => {
    assert.deepEqual(routineSummaries(richPlan(), "Thursday team"), []);
  });
});

describe("agreement with the 0.8.0 builder", () => {
  const selections: Array<[string, TopicId[]]> = [
    ["nothing", []],
    ["one topic", ["voice"]],
    ["several topics", ["first", "food", "contacts"]],
    ["every topic", [...TOPIC_IDS]],
  ];

  for (const [name, topics] of selections) {
    it(`matches 0.8.0 when selecting ${name}`, () => {
      const plan = richPlan();
      const subject = { name: plan.name, notes: plan.notes, type: "Person", author: plan.author };
      const legacy = legacyCore.validate(legacyCore.subset(subject, topics));
      const ported = buildHandover(plan, { profile: "Maya", topics });
      assert.deepStrictEqual(
        JSON.parse(JSON.stringify(ported)),
        JSON.parse(JSON.stringify(legacy)),
      );
    });
  }

  it("matches 0.8.0 for a pet profile, including its narrower topic set", () => {
    const plan = richPlan();
    const milo = findProfile(plan, "Milo")!;
    const subject = { name: milo.name, notes: milo.notes, type: milo.type, author: plan.author };
    const topics = [...TOPIC_IDS];
    const legacy = legacyCore.validate(legacyCore.subset(subject, topics));
    const ported = buildHandover(plan, { profile: "Milo", topics });
    assert.deepStrictEqual(
      JSON.parse(JSON.stringify(ported)),
      JSON.parse(JSON.stringify(legacy)),
    );
  });
});

describe("a handover carries only what was approved", () => {
  it("includes only the selected topics", () => {
    const handover = buildHandover(richPlan(), { profile: "Maya", topics: ["voice", "food"] });
    assert.deepEqual(Object.keys(handover.notes).sort(), ["food", "voice"]);
  });

  it("carries none of the plan's other data", () => {
    const handover = buildHandover(richPlan(), { profile: "Maya", topics: [...TOPIC_IDS] });
    for (const field of FORBIDDEN_IN_HANDOVER) {
      assert.equal(field in handover, false, `${field} must never reach a recipient`);
    }
  });

  it("carries no trace of the plan's other profiles", () => {
    const serialised = JSON.stringify(
      buildHandover(richPlan(), { profile: "Maya", topics: [...TOPIC_IDS] }),
    );
    assert.equal(serialised.includes("Milo"), false);
    assert.equal(serialised.includes("Thursday team"), false);
  });

  it("carries no trace of the wallet card or helper offers", () => {
    const serialised = JSON.stringify(
      buildHandover(richPlan(), { profile: "Maya", topics: [...TOPIC_IDS] }),
    );
    assert.equal(serialised.includes("07700 900123"), false, "the card's number must not leak");
    assert.equal(serialised.includes("Ellis"), false, "the offer's name must not leak");
  });

  it("carries no trace of the trip dates", () => {
    const plan = richPlan();
    const serialised = JSON.stringify(
      buildHandover(plan, {
        profile: "Maya",
        topics: [...TOPIC_IDS],
        routines: routineSummaries(plan, "Maya"),
      }),
    );
    assert.equal(serialised.includes(plan.planner!.trip!.from), false);
  });

  it("carries no financial amounts", () => {
    const plan = richPlan();
    const serialised = JSON.stringify(
      buildHandover(plan, {
        profile: "Maya",
        topics: [...TOPIC_IDS],
        routines: routineSummaries(plan, "Maya"),
      }),
    );
    assert.equal(serialised.includes("84.5"), false);
  });

  it("orders notes canonically, not by the order they were ticked", () => {
    const forwards = buildHandover(richPlan(), { profile: "Maya", topics: ["voice", "joy"] });
    const backwards = buildHandover(richPlan(), { profile: "Maya", topics: ["joy", "voice"] });
    assert.deepEqual(Object.keys(forwards.notes), Object.keys(backwards.notes));
  });
});

describe("omissions are reported rather than hidden", () => {
  it("reports a topic the profile has not answered", () => {
    const plan = fullPlan(); // only `voice` is written
    const { handover, omitted } = previewHandover(plan, {
      profile: "Maya",
      topics: ["voice", "safety"],
    });
    assert.deepEqual(Object.keys(handover.notes), ["voice"]);
    assert.deepEqual(omitted, [{ topic: "safety", reason: "not written" }]);
  });

  it("reports a topic the profile type cannot hold", () => {
    const { omitted } = previewHandover(richPlan(), { profile: "Milo", topics: ["voice"] });
    assert.deepEqual(omitted, [
      { topic: "voice", reason: "not allowed for this profile type" },
    ]);
  });

  it("never includes a topic a profile type cannot hold, for any type", () => {
    const plan = richPlan();
    for (const profile of profiles(plan)) {
      const handover = buildHandover(plan, { profile: profile.name, topics: [...TOPIC_IDS] });
      for (const topic of Object.keys(handover.notes) as TopicId[]) {
        assert.ok(
          ONTOLOGY[profile.type].includes(topic),
          `${profile.type} handover must not carry ${topic}`,
        );
      }
    }
  });
});

describe("the builder refuses rather than guessing", () => {
  it("refuses an unknown profile", () => {
    assert.throws(
      () => buildHandover(richPlan(), { profile: "Nobody", topics: [] }),
      HandoverRejected,
    );
  });

  it("refuses to build from a handover", () => {
    const handover = buildHandover(richPlan(), { profile: "Maya", topics: ["voice"] });
    assert.throws(
      () => buildHandover(handover, { profile: "Maya", topics: ["voice"] }),
      /only be built from a plan/,
    );
  });

  it("refuses a routine belonging to another profile", () => {
    const plan = richPlan();
    const milosWalk = routineSummaries(plan, "Milo")[0]!;
    assert.throws(
      () => buildHandover(plan, { profile: "Maya", topics: [], routines: [milosWalk] }),
      /does not belong to this profile/,
    );
  });

  it("refuses an invented routine line", () => {
    assert.throws(
      () =>
        buildHandover(richPlan(), {
          profile: "Maya",
          topics: [],
          routines: ["Hand over the door code · 09:00 · 15 min · Daily from 2026-12-01"],
        }),
      /does not belong to this profile/,
    );
  });

  it("refuses an unknown topic arriving from outside the type system", () => {
    assert.throws(
      () =>
        buildHandover(richPlan(), {
          profile: "Maya",
          topics: ["door_code"] as unknown as TopicId[],
        }),
      /Unknown topic/,
    );
  });
});

describe("the result is always openable by 0.8.0", () => {
  it("passes the 0.8.0 validator for every profile and selection", () => {
    const plan = richPlan();
    for (const profile of profiles(plan)) {
      const handover = buildHandover(plan, {
        profile: profile.name,
        topics: [...TOPIC_IDS],
        routines: routineSummaries(plan, profile.name),
      });
      assert.doesNotThrow(
        () => legacyCore.validate(handover),
        `0.8.0 rejected the handover for ${profile.name}`,
      );
    }
  });
});
