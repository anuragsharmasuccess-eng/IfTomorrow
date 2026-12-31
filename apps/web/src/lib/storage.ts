/**
 * Browser storage for the sealed envelope.
 *
 * Reads the same key the 0.8.0 application writes, so a plan created in the
 * current app opens here without an export step. That compatibility is the
 * whole point of migrating the envelope first.
 *
 * The Storage interface is injected rather than reached for globally, so this
 * module is testable without a DOM and cannot accidentally touch storage during
 * a server render.
 */

import { isEnvelope, type Envelope } from "@iftomorrow/core";

/** The key 0.8.0 uses. Changing it would orphan every existing plan. */
export const STORAGE_KEY = "iftomorrow:1";

/** The subset of the Storage API this module needs. */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function browserStore(): KeyValueStore | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    // Storage can throw outright when blocked by browser settings.
    return null;
  }
}

export function readEnvelope(store: KeyValueStore | null): string | null {
  if (!store) return null;
  const raw = store.getItem(STORAGE_KEY);
  if (raw === null) return null;
  try {
    return isEnvelope(JSON.parse(raw)) ? raw : null;
  } catch {
    return null;
  }
}

export function hasStoredPlan(store: KeyValueStore | null): boolean {
  return readEnvelope(store) !== null;
}

/**
 * Writes a sealed envelope, refusing anything that is not one.
 * `previous` implements the same guard 0.8.0 uses against two tabs clobbering
 * each other: the write only lands if storage still holds what the caller last
 * read. It is not a transaction, and it is not a substitute for the version
 * check the sync service performs.
 */
export function writeEnvelope(
  store: KeyValueStore | null,
  sealed: string,
  previous: string | null,
): void {
  if (!store) throw new Error("Browser storage is unavailable");
  let parsed: unknown;
  try {
    parsed = JSON.parse(sealed);
  } catch {
    throw new Error("Refusing to store a value that is not a sealed envelope");
  }
  if (!isEnvelope(parsed)) {
    throw new Error("Refusing to store a value that is not a sealed envelope");
  }
  if (store.getItem(STORAGE_KEY) !== previous) {
    throw new Error("The plan changed in another tab. Reload before saving.");
  }
  store.setItem(STORAGE_KEY, sealed);
}

export function clearEnvelope(store: KeyValueStore | null): void {
  store?.removeItem(STORAGE_KEY);
}

export function envelopeFormat(sealed: string): Envelope["format"] | null {
  try {
    const parsed: unknown = JSON.parse(sealed);
    return isEnvelope(parsed) ? parsed.format : null;
  } catch {
    return null;
  }
}
