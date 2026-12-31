/**
 * Differential tests: the 1.0 validator against the live 0.8.0 validator.
 *
 * The contract is agreement, not merely correctness. A 1.0 client that accepts
 * a plan 0.8.0 would reject could write a plan the user can never open again,
 * and there is no passphrase recovery to fall back on.
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { ACCEPTED, REJECTED } from "./fixtures.js";
import { legacyCore, legacyOntology, legacyPlanner } from "./legacy.js";
import { validatePlan } from "../src/validate.js";
import {
  AREAS,
  ONTOLOGY,
  PROFILE_TYPES,
  REPEATS,
  STATES,
  TOPIC_IDS,
  TYPE_FOR_AREA,
  isCalendarDay,
  normaliseAlias,
} from "../src/schema.js";

function attempt(run: () => unknown): { ok: boolean; value?: unknown } {
  try {
    return { ok: true, value: run() };
  } catch {
    return { ok: false };
  }
}

describe("constants match the 0.8.0 application", () => {
  it("topic identifiers are identical and in the same order", () => {
    assert.deepStrictEqual(
      [...TOPIC_IDS],
      legacyCore.topics.map((topic) => topic[0]),
    );
  });

  it("the ontology is identical", () => {
    assert.deepStrictEqual(
      Object.fromEntries(Object.entries(ONTOLOGY).map(([type, ids]) => [type, [...ids]])),
      legacyOntology.ontology,
    );
  });

  it("profile types, areas, states and repeats are identical", () => {
    assert.deepStrictEqual([...PROFILE_TYPES], legacyOntology.types);
    assert.deepStrictEqual([...AREAS], legacyPlanner.areas);
    assert.deepStrictEqual([...STATES], legacyPlanner.states);
    assert.deepStrictEqual([...REPEATS], legacyPlanner.repeats);
  });

  it("every area maps to the same profile type", () => {
    for (const area of AREAS) {
      assert.equal(TYPE_FOR_AREA[area], legacyOntology.typeFor(area), area);
    }
  });

  it("alias normalisation agrees", () => {
    for (const value of ["  Jo  ", "JO", "Thursday   team", "jo\tsmith", ""]) {
      assert.equal(normaliseAlias(value), legacyPlanner.normal(value), JSON.stringify(value));
    }
  });

  it("the strict day check agrees", () => {
    const days = [
      "2026-12-31",
      "2026-02-29",
      "2024-02-29",
      "2026-13-01",
      "2026-02-31",
      "1999-01-01",
      "26-01-01",
      "",
    ];
    for (const day of days) {
      assert.equal(isCalendarDay(day), legacyPlanner.validDay(day), day);
    }
  });
});

describe("plans accepted by 0.8.0 are accepted identically", () => {
  for (const [name, build] of ACCEPTED) {
    it(name, () => {
      const legacy = attempt(() => legacyCore.validate(build()));
      const ported = attempt(() => validatePlan(build()));

      assert.equal(legacy.ok, true, "fixture should be accepted by 0.8.0");
      assert.equal(ported.ok, true, "fixture should be accepted by the 1.0 port");
      assert.deepStrictEqual(
        JSON.parse(JSON.stringify(ported.value)),
        JSON.parse(JSON.stringify(legacy.value)),
        "validated output must be identical",
      );
    });
  }
});

describe("plans rejected by 0.8.0 are rejected too", () => {
  for (const [name, build] of REJECTED) {
    it(name, () => {
      const legacy = attempt(() => legacyCore.validate(build()));
      const ported = attempt(() => validatePlan(build()));

      assert.equal(legacy.ok, false, "fixture should be rejected by 0.8.0");
      assert.equal(
        ported.ok,
        false,
        "the 1.0 port accepted a plan 0.8.0 rejects, which would strand the user",
      );
    });
  }
});

describe("validation reconstructs rather than filters", () => {
  it("drops fields that are not part of the schema", () => {
    const plan = validatePlan({
      name: "Maya",
      author: "Jo",
      kind: "plan",
      notes: { voice: { text: "Give me time.", date: "2026-11-02" } },
      smuggled: "should not survive",
    } as never);
    assert.equal("smuggled" in plan, false);
  });

  it("drops plan-only fields from a handover", () => {
    const plan = validatePlan({
      name: "Maya",
      author: "Jo",
      kind: "handover",
      notes: {},
      planner: { tasks: [], trip: null },
      card: { first: "Jo", second: "", review: "2027-06-01" },
      learning: true,
    } as never);
    assert.equal(plan.planner, undefined);
    assert.equal(plan.card, undefined);
    assert.equal(plan.learning, undefined);
  });

  it("drops handover-only fields from a plan", () => {
    const plan = validatePlan({
      name: "Maya",
      author: "Jo",
      kind: "plan",
      notes: {},
      routines: ["Breakfast"],
      type: "Person",
    } as never);
    assert.equal(plan.routines, undefined);
    assert.equal(plan.type, undefined);
  });
});
