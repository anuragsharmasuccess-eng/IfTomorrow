/**
 * Guards the cross-language schema.
 *
 * schema/ontology.json is consumed by the Python service. If someone changes a
 * topic or an area in TypeScript and forgets to re-export, this test fails here
 * rather than as a mismatch in production.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import { buildSchema, schemaPath, serialiseSchema } from "../src/export-schema.js";
import { TOPIC_IDS } from "../src/schema.js";

describe("exported schema", () => {
  it("matches the committed schema/ontology.json", () => {
    let committed: string;
    try {
      committed = readFileSync(schemaPath(), "utf8");
    } catch {
      assert.fail(`schema/ontology.json is missing. Run: npm run export:schema`);
    }
    assert.equal(
      committed,
      serialiseSchema(),
      "schema/ontology.json is out of date. Run: npm run export:schema",
    );
  });

  it("carries every topic and a type for every area", () => {
    const schema = buildSchema();
    assert.deepEqual([...schema.topics], [...TOPIC_IDS]);
    for (const area of schema.areas) {
      assert.ok(schema.typeForArea[area], `no profile type for ${area}`);
      assert.ok(schema.ontology[schema.typeForArea[area]!], `no topics for ${area}`);
    }
  });
});
