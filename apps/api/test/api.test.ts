/**
 * Service tests.
 *
 * The suite that matters most is "the service cannot hold plaintext". It seals
 * real plans with @iftomorrow/core and then tries, in several ways, to get
 * readable care data past the boundary. Every attempt must be refused.
 */

import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import type { FastifyInstance } from "fastify";

import { deriveKey, seal, open, type Plan } from "@iftomorrow/core";
import { buildApp } from "../src/app.js";
import { MemoryStore } from "../src/store/memory.js";

const PASSPHRASE = "correct horse battery staple";

function samplePlan(): Plan {
  return {
    name: "Maya",
    author: "Jo",
    kind: "plan",
    notes: {
      voice: { text: "I point to what I want. Give me time.", date: "2026-11-02" },
      first: { text: "Knock, then wait.", date: "2026-11-02" },
    },
  };
}

let app: FastifyInstance;
let store: MemoryStore;
let sealed: string;

before(async () => {
  store = new MemoryStore();
  app = buildApp({ store });
  await app.ready();
  sealed = await seal(samplePlan(), await deriveKey(PASSPHRASE));
});

after(async () => {
  await app.close();
  await store.close();
});

async function createVault(): Promise<{ vaultId: string; accessKey: string; version: number }> {
  const response = await app.inject({
    method: "POST",
    url: "/v1/vaults",
    payload: JSON.parse(sealed),
  });
  assert.equal(response.statusCode, 201);
  return response.json();
}

function auth(accessKey: string): Record<string, string> {
  return { authorization: `Bearer ${accessKey}` };
}

describe("health", () => {
  it("reports ok", async () => {
    const response = await app.inject({ method: "GET", url: "/health" });
    assert.equal(response.statusCode, 200);
    assert.deepEqual(response.json(), { status: "ok" });
  });
});

describe("the service cannot hold plaintext", () => {
  it("refuses a plaintext plan", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/v1/vaults",
      payload: samplePlan(),
    });
    assert.equal(response.statusCode, 400);
    assert.equal(response.json().error, "rejected");
  });

  it("refuses an envelope with a plaintext field smuggled alongside it", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/v1/vaults",
      payload: { ...JSON.parse(sealed), name: "Maya", notes: { voice: "readable" } },
    });
    assert.equal(response.statusCode, 400);
    assert.match(response.json().reason, /unexpected field: name, notes/);
  });

  it("refuses an envelope missing its ciphertext", async () => {
    const { data: _data, ...withoutData } = JSON.parse(sealed);
    const response = await app.inject({ method: "POST", url: "/v1/vaults", payload: withoutData });
    assert.equal(response.statusCode, 400);
    assert.match(response.json().reason, /missing field: data/);
  });

  it("refuses a salt or iv of the wrong length", async () => {
    for (const [field, value] of [
      ["salt", Buffer.alloc(8).toString("base64")],
      ["iv", Buffer.alloc(16).toString("base64")],
    ] as const) {
      const response = await app.inject({
        method: "POST",
        url: "/v1/vaults",
        payload: { ...JSON.parse(sealed), [field]: value },
      });
      assert.equal(response.statusCode, 400, field);
      assert.match(response.json().reason, /bytes/, field);
    }
  });

  it("refuses ciphertext too short to carry an authentication tag", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/v1/vaults",
      payload: { ...JSON.parse(sealed), data: Buffer.alloc(4).toString("base64") },
    });
    assert.equal(response.statusCode, 400);
    assert.match(response.json().reason, /too short/);
  });

  it("refuses an unsupported envelope format", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/v1/vaults",
      payload: { ...JSON.parse(sealed), format: "IfTomorrow-4" },
    });
    assert.equal(response.statusCode, 400);
    assert.match(response.json().reason, /unsupported format/);
  });

  it("never echoes ciphertext in an error response", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/v1/vaults",
      payload: { ...JSON.parse(sealed), leaked: "x" },
    });
    const envelope = JSON.parse(sealed);
    assert.equal(response.payload.includes(envelope.data), false);
  });
});

describe("vault lifecycle", () => {
  it("creates a vault and returns the access key exactly once", async () => {
    const created = await createVault();
    assert.match(created.vaultId, /^[0-9a-f]{32}$/);
    assert.match(created.accessKey, /^[0-9a-f]{64}$/);
    assert.equal(created.version, 1);

    const read = await app.inject({
      method: "GET",
      url: `/v1/vaults/${created.vaultId}`,
      headers: auth(created.accessKey),
    });
    assert.equal(read.statusCode, 200);
    assert.equal("accessKey" in read.json(), false);
  });

  it("returns the stored envelope unchanged, and it still opens", async () => {
    const created = await createVault();
    const read = await app.inject({
      method: "GET",
      url: `/v1/vaults/${created.vaultId}`,
      headers: auth(created.accessKey),
    });
    const opened = await open(JSON.stringify(read.json().envelope), PASSPHRASE);
    assert.deepStrictEqual(opened.plan, samplePlan());
  });

  it("requires a valid access key", async () => {
    const created = await createVault();
    const anonymous = await app.inject({ method: "GET", url: `/v1/vaults/${created.vaultId}` });
    assert.equal(anonymous.statusCode, 401);

    const wrong = await app.inject({
      method: "GET",
      url: `/v1/vaults/${created.vaultId}`,
      headers: auth("0".repeat(64)),
    });
    assert.equal(wrong.statusCode, 401);
  });

  it("treats an unknown vault as not found, whatever the key", async () => {
    const response = await app.inject({
      method: "GET",
      url: `/v1/vaults/${"a".repeat(32)}`,
      headers: auth("0".repeat(64)),
    });
    assert.equal(response.statusCode, 401);
  });

  it("rejects a malformed vault identifier", async () => {
    const response = await app.inject({ method: "GET", url: "/v1/vaults/not-a-vault" });
    assert.equal(response.statusCode, 404);
  });

  it("deletes a vault", async () => {
    const created = await createVault();
    const deleted = await app.inject({
      method: "DELETE",
      url: `/v1/vaults/${created.vaultId}`,
      headers: auth(created.accessKey),
    });
    assert.equal(deleted.statusCode, 204);

    const read = await app.inject({
      method: "GET",
      url: `/v1/vaults/${created.vaultId}`,
      headers: auth(created.accessKey),
    });
    assert.equal(read.statusCode, 401);
  });
});

describe("concurrent writes", () => {
  it("requires If-Match", async () => {
    const created = await createVault();
    const response = await app.inject({
      method: "PUT",
      url: `/v1/vaults/${created.vaultId}`,
      headers: auth(created.accessKey),
      payload: JSON.parse(sealed),
    });
    assert.equal(response.statusCode, 428);
  });

  it("increments the version on a successful write", async () => {
    const created = await createVault();
    const response = await app.inject({
      method: "PUT",
      url: `/v1/vaults/${created.vaultId}`,
      headers: { ...auth(created.accessKey), "if-match": "1" },
      payload: JSON.parse(sealed),
    });
    assert.equal(response.statusCode, 200);
    assert.equal(response.json().version, 2);
    assert.equal(response.headers.etag, "2");
  });

  it("refuses a stale write and reports the current version", async () => {
    const created = await createVault();
    const headers = { ...auth(created.accessKey), "if-match": "1" };
    const first = await app.inject({
      method: "PUT",
      url: `/v1/vaults/${created.vaultId}`,
      headers,
      payload: JSON.parse(sealed),
    });
    assert.equal(first.statusCode, 200);

    // A second device that still believes the version is 1.
    const second = await app.inject({
      method: "PUT",
      url: `/v1/vaults/${created.vaultId}`,
      headers,
      payload: JSON.parse(sealed),
    });
    assert.equal(second.statusCode, 409);
    assert.deepEqual(second.json(), { error: "version_conflict", currentVersion: 2 });
  });

  it("does not lose a write when two devices race", async () => {
    const created = await createVault();
    const write = () =>
      app.inject({
        method: "PUT",
        url: `/v1/vaults/${created.vaultId}`,
        headers: { ...auth(created.accessKey), "if-match": "1" },
        payload: JSON.parse(sealed),
      });
    const [a, b] = await Promise.all([write(), write()]);
    const codes = [a.statusCode, b.statusCode].sort();
    assert.deepEqual(codes, [200, 409], "exactly one writer should win");
  });
});

describe("handovers", () => {
  it("can be collected exactly once", async () => {
    const created = await app.inject({
      method: "POST",
      url: "/v1/handovers",
      payload: JSON.parse(sealed),
    });
    assert.equal(created.statusCode, 201);
    const { token } = created.json();

    const first = await app.inject({ method: "GET", url: `/v1/handovers/${token}` });
    assert.equal(first.statusCode, 200);
    const opened = await open(JSON.stringify(first.json().envelope), PASSPHRASE);
    assert.deepStrictEqual(opened.plan, samplePlan());

    const second = await app.inject({ method: "GET", url: `/v1/handovers/${token}` });
    assert.equal(second.statusCode, 404);
  });

  it("expires", async () => {
    const shortLived = buildApp({ store, handoverTtlMinutes: 1 });
    await shortLived.ready();
    const created = await shortLived.inject({
      method: "POST",
      url: "/v1/handovers",
      payload: JSON.parse(sealed),
    });
    const { token } = created.json();

    const future = new Date(Date.now() + 2 * 60_000);
    assert.equal(await store.collectHandover(token, future), null);
    assert.equal(await store.purgeExpired(future) >= 1, true);
    await shortLived.close();
  });

  it("does not distinguish missing, expired and already collected", async () => {
    const missing = await app.inject({ method: "GET", url: `/v1/handovers/${"b".repeat(32)}` });
    assert.equal(missing.statusCode, 404);
    assert.deepEqual(missing.json(), { error: "not_found" });
  });
});

describe("response hygiene", () => {
  it("sets no-store and hardening headers", async () => {
    const response = await app.inject({ method: "GET", url: "/health" });
    assert.equal(response.headers["cache-control"], "no-store");
    assert.equal(response.headers["x-content-type-options"], "nosniff");
    assert.equal(response.headers["referrer-policy"], "no-referrer");
  });
});
