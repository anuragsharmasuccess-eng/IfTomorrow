/**
 * Writes schema/ontology.json, the single source of truth shared across
 * languages.
 *
 * The Python service and the database constraints both need the topic list and
 * the area mapping. Retyping them in three places guarantees they drift, and a
 * drifted ontology means a task silently referencing a topic its profile type
 * cannot hold. So TypeScript owns the definition, this script exports it, and
 * `npm test` in this package fails if the committed file no longer matches.
 *
 * Run: npm run export:schema
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
  AREAS,
  ENVELOPE_FORMATS,
  LIMITS,
  MINUTES,
  ONTOLOGY,
  PROFILE_TYPES,
  REPEATS,
  STATES,
  TOPIC_IDS,
  TYPE_FOR_AREA,
} from "./index.js";

export interface ExportedSchema {
  $comment: string;
  version: number;
  topics: readonly string[];
  profileTypes: readonly string[];
  ontology: Record<string, readonly string[]>;
  areas: readonly string[];
  typeForArea: Record<string, string>;
  states: readonly string[];
  repeats: readonly string[];
  minutes: readonly number[];
  envelopeFormats: readonly string[];
  limits: Record<string, number>;
}

export function buildSchema(): ExportedSchema {
  return {
    $comment:
      "Generated from packages/core/src/schema.ts by `npm run export:schema`. Do not edit by hand.",
    version: 3,
    topics: TOPIC_IDS,
    profileTypes: PROFILE_TYPES,
    ontology: Object.fromEntries(
      Object.entries(ONTOLOGY).map(([type, ids]) => [type, [...ids]]),
    ),
    areas: AREAS,
    typeForArea: { ...TYPE_FOR_AREA },
    states: STATES,
    repeats: REPEATS,
    minutes: MINUTES,
    envelopeFormats: ENVELOPE_FORMATS,
    limits: { ...LIMITS },
  };
}

export function schemaPath(): string {
  const here = dirname(fileURLToPath(import.meta.url));
  // build/src -> packages/core -> packages -> repository root
  return resolve(here, "..", "..", "..", "..", "schema", "ontology.json");
}

export function serialiseSchema(): string {
  return `${JSON.stringify(buildSchema(), null, 2)}\n`;
}

function main(): void {
  const target = schemaPath();
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, serialiseSchema(), "utf8");
  console.log(`Wrote ${target}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main();
}
