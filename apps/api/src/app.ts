/**
 * Fastify application factory.
 *
 * Exported separately from the server bootstrap so tests can drive it with
 * `app.inject()` and no open socket.
 */

import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import Fastify, { type FastifyInstance, type FastifyRequest } from "fastify";

import { EnvelopeRejected, MAX_ENVELOPE_BYTES, isOpaqueId, parseEnvelope } from "./guard.js";
import { VersionConflict, type VaultStore } from "./store/types.js";

export interface AppOptions {
  store: VaultStore;
  /** How long a handover stays collectable. */
  handoverTtlMinutes?: number;
  logger?: boolean;
}

export const DEFAULT_HANDOVER_TTL_MINUTES = 60 * 24 * 7;

function opaqueId(): string {
  return randomBytes(16).toString("hex");
}

function accessKey(): string {
  return randomBytes(32).toString("hex");
}

function hashAccessKey(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

/** Constant-time comparison, so a wrong key cannot be found byte by byte. */
function sameHash(a: string, b: string): boolean {
  const left = Buffer.from(a, "hex");
  const right = Buffer.from(b, "hex");
  return left.length === right.length && timingSafeEqual(left, right);
}

function bearer(request: FastifyRequest): string | null {
  const header = request.headers.authorization;
  if (typeof header !== "string") return null;
  const [scheme, value] = header.split(" ");
  if (scheme?.toLowerCase() !== "bearer" || !value) return null;
  return value;
}

export function buildApp(options: AppOptions): FastifyInstance {
  const { store } = options;
  const handoverTtlMinutes = options.handoverTtlMinutes ?? DEFAULT_HANDOVER_TTL_MINUTES;

  const app = Fastify({
    logger: options.logger ?? false,
    bodyLimit: MAX_ENVELOPE_BYTES + 1024,
    // The envelope's `data` field must never reach a log line.
    disableRequestLogging: true,
  });

  app.addHook("onSend", async (_request, reply) => {
    reply.header("cache-control", "no-store");
    reply.header("x-content-type-options", "nosniff");
    reply.header("referrer-policy", "no-referrer");
    return undefined;
  });

  app.setErrorHandler((error, _request, reply) => {
    if (error instanceof EnvelopeRejected) {
      return reply.code(400).send({ error: "rejected", reason: error.reason });
    }
    if ((error as { statusCode?: number }).statusCode === 413) {
      return reply.code(413).send({ error: "too_large" });
    }
    app.log.error({ err: error.message }, "unhandled error");
    return reply.code(500).send({ error: "internal" });
  });

  app.get("/health", async () => ({ status: "ok" }));

  /**
   * Creates a vault. The client sends an already-sealed envelope; the service
   * mints the identifier and the access key, returns the key once, and keeps
   * only its hash.
   */
  app.post("/v1/vaults", async (request, reply) => {
    const envelope = parseEnvelope(request.body);
    const vaultId = opaqueId();
    const key = accessKey();
    const record = await store.createVault(vaultId, hashAccessKey(key), envelope);
    return reply.code(201).send({
      vaultId: record.vaultId,
      version: record.version,
      // Shown once. There is no recovery, by design.
      accessKey: key,
    });
  });

  async function authorise(request: FastifyRequest, vaultId: string): Promise<boolean> {
    const key = bearer(request);
    if (!key) return false;
    const stored = await store.accessKeyHash(vaultId);
    if (!stored) return false;
    return sameHash(stored, hashAccessKey(key));
  }

  app.get<{ Params: { vaultId: string } }>("/v1/vaults/:vaultId", async (request, reply) => {
    const { vaultId } = request.params;
    if (!isOpaqueId(vaultId)) return reply.code(404).send({ error: "not_found" });
    if (!(await authorise(request, vaultId))) {
      return reply.code(401).send({ error: "unauthorised" });
    }
    const record = await store.readVault(vaultId);
    if (!record) return reply.code(404).send({ error: "not_found" });
    return reply
      .header("etag", String(record.version))
      .send({ version: record.version, envelope: record.envelope, updatedAt: record.updatedAt });
  });

  /**
   * Writes a new version. `If-Match` carries the version the client last saw;
   * a mismatch returns 409 with the current version so the client can open both
   * and merge. Merging happens in the client, because only the client can read.
   */
  app.put<{ Params: { vaultId: string } }>("/v1/vaults/:vaultId", async (request, reply) => {
    const { vaultId } = request.params;
    if (!isOpaqueId(vaultId)) return reply.code(404).send({ error: "not_found" });
    if (!(await authorise(request, vaultId))) {
      return reply.code(401).send({ error: "unauthorised" });
    }

    const ifMatch = request.headers["if-match"];
    const expectedVersion = Number(ifMatch);
    if (typeof ifMatch !== "string" || !Number.isInteger(expectedVersion) || expectedVersion < 1) {
      return reply.code(428).send({ error: "if_match_required" });
    }

    const envelope = parseEnvelope(request.body);
    try {
      const record = await store.writeVault(vaultId, expectedVersion, envelope);
      return reply.header("etag", String(record.version)).send({
        version: record.version,
        updatedAt: record.updatedAt,
      });
    } catch (error) {
      if (error instanceof VersionConflict) {
        return reply
          .code(409)
          .send({ error: "version_conflict", currentVersion: error.currentVersion });
      }
      throw error;
    }
  });

  app.delete<{ Params: { vaultId: string } }>("/v1/vaults/:vaultId", async (request, reply) => {
    const { vaultId } = request.params;
    if (!isOpaqueId(vaultId)) return reply.code(404).send({ error: "not_found" });
    if (!(await authorise(request, vaultId))) {
      return reply.code(401).send({ error: "unauthorised" });
    }
    const deleted = await store.deleteVault(vaultId);
    return deleted ? reply.code(204).send() : reply.code(404).send({ error: "not_found" });
  });

  /**
   * Stores a sealed handover for collection. The recipient's passphrase is
   * agreed out of band, so the token alone does not open anything.
   */
  app.post("/v1/handovers", async (request, reply) => {
    const envelope = parseEnvelope(request.body);
    const token = opaqueId();
    const expiresAt = new Date(Date.now() + handoverTtlMinutes * 60_000);
    await store.createHandover(token, envelope, expiresAt);
    return reply.code(201).send({ token, expiresAt });
  });

  app.get<{ Params: { token: string } }>("/v1/handovers/:token", async (request, reply) => {
    const { token } = request.params;
    if (!isOpaqueId(token)) return reply.code(404).send({ error: "not_found" });
    const record = await store.collectHandover(token, new Date());
    // Missing, expired and already-collected are one response, so a caller
    // cannot probe which tokens once existed.
    if (!record) return reply.code(404).send({ error: "not_found" });
    return reply.send({ envelope: record.envelope, expiresAt: record.expiresAt });
  });

  return app;
}
