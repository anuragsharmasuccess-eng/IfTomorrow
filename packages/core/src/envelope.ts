/**
 * The IfTomorrow sealed envelope.
 *
 * This is the one format that crosses trust boundaries: browser storage,
 * exported .ift files, and the sync service. It is byte-compatible with the
 * 0.8.0 application in dist/core.js, so a plan written by either implementation
 * opens in the other. packages/core/test/compat.test.ts proves this against the
 * live 0.8.0 module rather than against a copied fixture.
 *
 * Do not change the parameters below without a migration. Changing the
 * iteration count, salt length or IV length silently makes existing plans
 * unopenable, and there is no recovery path.
 */

import { LIMITS, type Plan } from "./schema.js";
import { validatePlan } from "./validate.js";

export const ENVELOPE_FORMATS = ["IfTomorrow-1", "IfTomorrow-2", "IfTomorrow-3"] as const;
export type EnvelopeFormat = (typeof ENVELOPE_FORMATS)[number];

export const KDF = {
  name: "PBKDF2",
  hash: "SHA-256",
  iterations: 600_000,
  saltBytes: 16,
} as const;

export const CIPHER = {
  name: "AES-GCM",
  length: 256,
  ivBytes: 12,
} as const;

export const MIN_PASSPHRASE = 12;

/** A sealed envelope. `data`, `salt` and `iv` are Base64. */
export interface Envelope {
  format: EnvelopeFormat;
  salt: string;
  iv: string;
  data: string;
}

/** A derived key and the salt it was derived from. The key is non-extractable. */
export interface Session {
  key: CryptoKey;
  salt: Uint8Array;
}

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

function subtle(): SubtleCrypto {
  const webcrypto = globalThis.crypto;
  if (!webcrypto?.subtle) {
    throw new Error("Web Crypto is unavailable in this environment");
  }
  return webcrypto.subtle;
}

function randomBytes(length: number): Uint8Array {
  return globalThis.crypto.getRandomValues(new Uint8Array(length));
}

/** Base64, matching the 0.8.0 implementation byte for byte. */
export function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

export function fromBase64(value: string): Uint8Array {
  return Uint8Array.from(atob(value), (character) => character.charCodeAt(0));
}

/**
 * Derives the AES-GCM key. Deliberately slow: 600,000 PBKDF2 iterations is
 * roughly a second of work, which is the point.
 */
export async function deriveKey(
  passphrase: string,
  salt: Uint8Array = randomBytes(KDF.saltBytes),
): Promise<Session> {
  if (passphrase.length < MIN_PASSPHRASE) {
    throw new Error(`Passphrase must be at least ${MIN_PASSPHRASE} characters`);
  }
  if (salt.length !== KDF.saltBytes) {
    throw new Error(`Salt must be ${KDF.saltBytes} bytes`);
  }
  const base = await subtle().importKey(
    "raw",
    textEncoder.encode(passphrase) as unknown as BufferSource,
    KDF.name,
    false,
    ["deriveKey"],
  );
  const key = await subtle().deriveKey(
    {
      name: KDF.name,
      hash: KDF.hash,
      iterations: KDF.iterations,
      salt: salt as unknown as BufferSource,
    },
    base,
    { name: CIPHER.name, length: CIPHER.length },
    false,
    ["encrypt", "decrypt"],
  );
  return { key, salt };
}

/**
 * Chooses the lowest envelope version that can represent this plan, so that a
 * plan using no new fields stays readable by older clients. Mirrors the format
 * selection in dist/core.js exactly.
 */
export function detectFormat(plan: Plan): EnvelopeFormat {
  const needsThree =
    plan.offers !== undefined ||
    plan.card !== undefined ||
    plan.routines !== undefined ||
    plan.circle !== undefined ||
    plan.learning !== undefined ||
    plan.type !== undefined ||
    (plan.planner?.tasks.some((task) => task.alternate !== undefined) ?? false) ||
    (plan.planner?.tasks.some((task) => task.topic !== undefined) ?? false);
  if (needsThree) return "IfTomorrow-3";
  return plan.planner !== undefined ? "IfTomorrow-2" : "IfTomorrow-1";
}

export function isEnvelope(value: unknown): value is Envelope {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return (
    (ENVELOPE_FORMATS as readonly string[]).includes(candidate.format as string) &&
    typeof candidate.salt === "string" &&
    typeof candidate.iv === "string" &&
    typeof candidate.data === "string"
  );
}

/** Encrypts a plan. Each call uses a fresh random IV. */
export async function seal(plan: Plan, session: Session): Promise<string> {
  const validated = validatePlan(plan);
  const iv = randomBytes(CIPHER.ivBytes);
  const ciphertext = await subtle().encrypt(
    { name: CIPHER.name, iv: iv as unknown as BufferSource },
    session.key,
    textEncoder.encode(JSON.stringify(validated)) as unknown as BufferSource,
  );
  const envelope: Envelope = {
    format: detectFormat(validated),
    salt: toBase64(session.salt),
    iv: toBase64(iv),
    data: toBase64(new Uint8Array(ciphertext)),
  };
  return JSON.stringify(envelope);
}

export interface OpenedPlan {
  session: Session;
  plan: Plan;
  format: EnvelopeFormat;
}

/**
 * Opens a sealed envelope. Rejects unsupported versions without touching
 * anything already stored, so a future format can never destroy a current plan.
 */
export async function open(raw: string, passphrase: string): Promise<OpenedPlan> {
  if (raw.length > LIMITS.envelopeBytes) {
    throw new Error("Envelope too large");
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error("Invalid file");
  }
  if (!isEnvelope(parsed)) {
    throw new Error("Invalid file");
  }
  const iv = fromBase64(parsed.iv);
  const salt = fromBase64(parsed.salt);
  if (iv.length !== CIPHER.ivBytes || salt.length !== KDF.saltBytes) {
    throw new Error("Invalid file");
  }
  const session = await deriveKey(passphrase, salt);
  let plaintext: ArrayBuffer;
  try {
    plaintext = await subtle().decrypt(
      { name: CIPHER.name, iv: iv as unknown as BufferSource },
      session.key,
      fromBase64(parsed.data) as unknown as BufferSource,
    );
  } catch {
    // Authentication failure. Indistinguishable from a wrong passphrase by
    // design, so the error must not say which it was.
    throw new Error("Could not open with that passphrase");
  }
  return {
    session,
    plan: validatePlan(JSON.parse(textDecoder.decode(plaintext))),
    format: parsed.format,
  };
}
