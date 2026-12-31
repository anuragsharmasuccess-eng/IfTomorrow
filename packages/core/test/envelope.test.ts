/**
 * Envelope tests, including cross-implementation compatibility.
 *
 * A plan sealed by either implementation must open in the other. These tests
 * exercise the real 0.8.0 module, so a divergence fails the build rather than
 * reaching a user who has no recovery path.
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { fullPlan, handover, minimalPlan, plannerPlan } from "./fixtures.js";
import { legacyCore } from "./legacy.js";
import {
  CIPHER,
  KDF,
  MIN_PASSPHRASE,
  deriveKey,
  detectFormat,
  fromBase64,
  isEnvelope,
  open,
  seal,
} from "../src/envelope.js";
import { LIMITS } from "../src/schema.js";

const PASSPHRASE = "correct horse battery staple";

describe("key derivation", () => {
  it("uses the documented parameters", () => {
    assert.equal(KDF.iterations, 600_000);
    assert.equal(KDF.hash, "SHA-256");
    assert.equal(KDF.saltBytes, 16);
    assert.equal(CIPHER.name, "AES-GCM");
    assert.equal(CIPHER.length, 256);
    assert.equal(CIPHER.ivBytes, 12);
  });

  it("refuses a passphrase under the minimum length", async () => {
    await assert.rejects(() => deriveKey("x".repeat(MIN_PASSPHRASE - 1)), /at least/);
  });

  it("refuses a salt of the wrong length", async () => {
    await assert.rejects(() => deriveKey(PASSPHRASE, new Uint8Array(8)), /16 bytes/);
  });

  it("derives a non-extractable key", async () => {
    const { key } = await deriveKey(PASSPHRASE);
    assert.equal(key.extractable, false);
  });
});

describe("seal and open", () => {
  it("round trips a plan", async () => {
    const session = await deriveKey(PASSPHRASE);
    const sealed = await seal(fullPlan(), session);
    const opened = await open(sealed, PASSPHRASE);
    assert.deepStrictEqual(opened.plan, fullPlan());
  });

  it("uses a fresh initialisation vector for every seal", async () => {
    const session = await deriveKey(PASSPHRASE);
    const first = JSON.parse(await seal(minimalPlan(), session));
    const second = JSON.parse(await seal(minimalPlan(), session));
    assert.notEqual(first.iv, second.iv);
    assert.notEqual(first.data, second.data);
    assert.equal(fromBase64(first.iv).length, CIPHER.ivBytes);
  });

  it("rejects the wrong passphrase without revealing which part failed", async () => {
    const session = await deriveKey(PASSPHRASE);
    const sealed = await seal(minimalPlan(), session);
    await assert.rejects(() => open(sealed, "a different passphrase"), (error: Error) => {
      assert.match(error.message, /Could not open with that passphrase/);
      assert.doesNotMatch(error.message, /salt|iv|tag|cipher/i);
      return true;
    });
  });

  it("rejects tampered ciphertext", async () => {
    const session = await deriveKey(PASSPHRASE);
    const envelope = JSON.parse(await seal(minimalPlan(), session));
    const bytes = fromBase64(envelope.data);
    bytes[0] = (bytes[0]! + 1) % 256;
    envelope.data = Buffer.from(bytes).toString("base64");
    await assert.rejects(() => open(JSON.stringify(envelope), PASSPHRASE));
  });

  it("rejects an unsupported format without touching anything", async () => {
    const session = await deriveKey(PASSPHRASE);
    const envelope = JSON.parse(await seal(minimalPlan(), session));
    envelope.format = "IfTomorrow-4";
    await assert.rejects(() => open(JSON.stringify(envelope), PASSPHRASE), /Invalid file/);
  });

  it("rejects an oversized envelope before doing any work", async () => {
    const oversized = "x".repeat(LIMITS.envelopeBytes + 1);
    await assert.rejects(() => open(oversized, PASSPHRASE), /too large/i);
  });

  it("rejects malformed JSON", async () => {
    await assert.rejects(() => open("{not json", PASSPHRASE), /Invalid file/);
  });
});

describe("format detection", () => {
  it("keeps a plain guide readable by the oldest clients", () => {
    assert.equal(detectFormat(minimalPlan()), "IfTomorrow-1");
  });

  it("marks a planner as version 2", () => {
    const plan = plannerPlan();
    plan.planner!.tasks = [{ ...plan.planner!.tasks[0]! }];
    assert.equal(detectFormat(plan), "IfTomorrow-2");
  });

  it("marks circle, card, learning and task topics as version 3", () => {
    assert.equal(detectFormat(fullPlan()), "IfTomorrow-3");
    assert.equal(detectFormat(handover()), "IfTomorrow-3");
    assert.equal(detectFormat({ ...minimalPlan(), learning: false }), "IfTomorrow-3");
  });
});

describe("envelope shape", () => {
  it("recognises a well-formed envelope", async () => {
    const session = await deriveKey(PASSPHRASE);
    assert.equal(isEnvelope(JSON.parse(await seal(minimalPlan(), session))), true);
  });

  it("rejects anything that is not one", () => {
    assert.equal(isEnvelope(null), false);
    assert.equal(isEnvelope({ format: "IfTomorrow-1" }), false);
    assert.equal(isEnvelope({ format: "other", salt: "", iv: "", data: "" }), false);
  });
});

describe("compatibility with the 0.8.0 application", () => {
  for (const [name, build] of [
    ["minimal plan", minimalPlan],
    ["plan with planner", plannerPlan],
    ["full plan", fullPlan],
    ["handover", handover],
  ] as const) {
    it(`0.8.0 opens a ${name} sealed by 1.0`, async () => {
      const session = await deriveKey(PASSPHRASE);
      const sealed = await seal(build(), session);
      const reopened = await legacyCore.openPlan(sealed, PASSPHRASE);
      assert.deepStrictEqual(
        JSON.parse(JSON.stringify(reopened.plan)),
        JSON.parse(JSON.stringify(build())),
      );
    });

    it(`1.0 opens a ${name} sealed by 0.8.0`, async () => {
      const session = await legacyCore.keys(PASSPHRASE);
      const sealed = await legacyCore.seal(build(), session);
      const opened = await open(sealed, PASSPHRASE);
      assert.deepStrictEqual(opened.plan, build());
    });
  }

  it("agrees on the derived key, so either can read the other's salt", async () => {
    const legacySession = await legacyCore.keys(PASSPHRASE);
    const sealed = await legacyCore.seal(fullPlan(), legacySession);
    const envelope = JSON.parse(sealed);
    const ported = await deriveKey(PASSPHRASE, fromBase64(envelope.salt));
    assert.deepStrictEqual([...ported.salt], [...legacySession.salt]);
    const opened = await open(sealed, PASSPHRASE);
    assert.equal(opened.format, envelope.format);
  });
});
