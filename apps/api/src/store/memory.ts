/**
 * In-memory store for tests and local development.
 *
 * Behaviour must match PostgresStore exactly, including the version-conflict
 * semantics, because the test suite runs against this one. Where the two can
 * drift, prefer changing this file to match the SQL rather than the reverse.
 */

import type { Envelope } from "@iftomorrow/core";
import {
  VersionConflict,
  type HandoverRecord,
  type VaultRecord,
  type VaultStore,
} from "./types.js";

interface StoredVault extends VaultRecord {
  accessKeyHash: string;
}

export class MemoryStore implements VaultStore {
  readonly #vaults = new Map<string, StoredVault>();
  readonly #handovers = new Map<string, HandoverRecord>();

  async createVault(
    vaultId: string,
    accessKeyHash: string,
    envelope: Envelope,
  ): Promise<VaultRecord> {
    if (this.#vaults.has(vaultId)) throw new Error("Vault already exists");
    const record: StoredVault = {
      vaultId,
      version: 1,
      envelope,
      updatedAt: new Date(),
      accessKeyHash,
    };
    this.#vaults.set(vaultId, record);
    return this.#public(record);
  }

  async accessKeyHash(vaultId: string): Promise<string | null> {
    return this.#vaults.get(vaultId)?.accessKeyHash ?? null;
  }

  async readVault(vaultId: string): Promise<VaultRecord | null> {
    const record = this.#vaults.get(vaultId);
    return record ? this.#public(record) : null;
  }

  async writeVault(
    vaultId: string,
    expectedVersion: number,
    envelope: Envelope,
  ): Promise<VaultRecord> {
    const record = this.#vaults.get(vaultId);
    if (!record) throw new Error("Vault not found");
    if (record.version !== expectedVersion) throw new VersionConflict(record.version);
    record.version += 1;
    record.envelope = envelope;
    record.updatedAt = new Date();
    return this.#public(record);
  }

  async deleteVault(vaultId: string): Promise<boolean> {
    return this.#vaults.delete(vaultId);
  }

  async createHandover(
    token: string,
    envelope: Envelope,
    expiresAt: Date,
  ): Promise<HandoverRecord> {
    const record: HandoverRecord = { token, envelope, expiresAt, collectedAt: null };
    this.#handovers.set(token, record);
    return { ...record };
  }

  async collectHandover(token: string, now: Date): Promise<HandoverRecord | null> {
    const record = this.#handovers.get(token);
    if (!record || record.collectedAt !== null || record.expiresAt <= now) return null;
    record.collectedAt = now;
    return { ...record };
  }

  async purgeExpired(now: Date): Promise<number> {
    let removed = 0;
    for (const [token, record] of this.#handovers) {
      if (record.expiresAt <= now) {
        this.#handovers.delete(token);
        removed += 1;
      }
    }
    return removed;
  }

  async close(): Promise<void> {
    this.#vaults.clear();
    this.#handovers.clear();
  }

  #public(record: StoredVault): VaultRecord {
    return {
      vaultId: record.vaultId,
      version: record.version,
      envelope: record.envelope,
      updatedAt: record.updatedAt,
    };
  }
}
