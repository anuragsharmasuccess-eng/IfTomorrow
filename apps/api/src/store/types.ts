/**
 * Storage contract.
 *
 * Note what a record does not contain: no name, no email, no device
 * identifier, no plaintext. A vault is an opaque id, a hash of an access key,
 * a version counter and an opaque blob. That is the whole schema, and keeping
 * it that way is what keeps the service out of scope as a holder of care data.
 */

import type { Envelope } from "@iftomorrow/core";

export interface VaultRecord {
  vaultId: string;
  /** Monotonic, incremented on every write. Used for optimistic concurrency. */
  version: number;
  envelope: Envelope;
  updatedAt: Date;
}

export interface HandoverRecord {
  token: string;
  envelope: Envelope;
  expiresAt: Date;
  /** Burn-after-reading: a handover can be collected once. */
  collectedAt: Date | null;
}

export class VersionConflict extends Error {
  readonly currentVersion: number;
  constructor(currentVersion: number) {
    super("Version conflict");
    this.name = "VersionConflict";
    this.currentVersion = currentVersion;
  }
}

export interface VaultStore {
  createVault(vaultId: string, accessKeyHash: string, envelope: Envelope): Promise<VaultRecord>;
  /** Returns the stored access key hash, or null when the vault does not exist. */
  accessKeyHash(vaultId: string): Promise<string | null>;
  readVault(vaultId: string): Promise<VaultRecord | null>;
  /** Throws VersionConflict when expectedVersion is not the current version. */
  writeVault(vaultId: string, expectedVersion: number, envelope: Envelope): Promise<VaultRecord>;
  deleteVault(vaultId: string): Promise<boolean>;

  createHandover(token: string, envelope: Envelope, expiresAt: Date): Promise<HandoverRecord>;
  /** Marks the handover collected and returns it, or null if missing, expired or already taken. */
  collectHandover(token: string, now: Date): Promise<HandoverRecord | null>;
  /** Removes expired handovers. Returns how many were removed. */
  purgeExpired(now: Date): Promise<number>;

  close(): Promise<void>;
}
