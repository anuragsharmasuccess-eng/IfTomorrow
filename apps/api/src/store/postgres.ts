/**
 * Postgres store.
 *
 * Every statement is parameterised. The envelope is stored as jsonb so that
 * Postgres validates its shape, and no index is ever placed on its contents —
 * an index on ciphertext would be useless, and an index on anything else would
 * mean the service had started holding something it should not.
 */

import { Pool, type PoolConfig } from "pg";
import type { Envelope } from "@iftomorrow/core";
import {
  VersionConflict,
  type HandoverRecord,
  type VaultRecord,
  type VaultStore,
} from "./types.js";

interface VaultRow {
  vault_id: string;
  version: string | number;
  envelope: Envelope;
  updated_at: Date;
}

interface HandoverRow {
  token: string;
  envelope: Envelope;
  expires_at: Date;
  collected_at: Date | null;
}

function toVault(row: VaultRow): VaultRecord {
  return {
    vaultId: row.vault_id,
    version: Number(row.version),
    envelope: row.envelope,
    updatedAt: row.updated_at,
  };
}

export class PostgresStore implements VaultStore {
  readonly #pool: Pool;

  constructor(config: PoolConfig) {
    this.#pool = new Pool(config);
  }

  async createVault(
    vaultId: string,
    accessKeyHash: string,
    envelope: Envelope,
  ): Promise<VaultRecord> {
    const { rows } = await this.#pool.query<VaultRow>(
      `INSERT INTO vaults (vault_id, access_key_hash, version, envelope)
       VALUES ($1, $2, 1, $3)
       RETURNING vault_id, version, envelope, updated_at`,
      [vaultId, accessKeyHash, envelope],
    );
    return toVault(rows[0]!);
  }

  async accessKeyHash(vaultId: string): Promise<string | null> {
    const { rows } = await this.#pool.query<{ access_key_hash: string }>(
      "SELECT access_key_hash FROM vaults WHERE vault_id = $1",
      [vaultId],
    );
    return rows[0]?.access_key_hash ?? null;
  }

  async readVault(vaultId: string): Promise<VaultRecord | null> {
    const { rows } = await this.#pool.query<VaultRow>(
      "SELECT vault_id, version, envelope, updated_at FROM vaults WHERE vault_id = $1",
      [vaultId],
    );
    return rows[0] ? toVault(rows[0]) : null;
  }

  async writeVault(
    vaultId: string,
    expectedVersion: number,
    envelope: Envelope,
  ): Promise<VaultRecord> {
    // The version predicate makes this a compare-and-set, so two devices
    // writing at once cannot silently overwrite one another.
    const { rows } = await this.#pool.query<VaultRow>(
      `UPDATE vaults
          SET envelope = $3, version = version + 1, updated_at = now()
        WHERE vault_id = $1 AND version = $2
        RETURNING vault_id, version, envelope, updated_at`,
      [vaultId, expectedVersion, envelope],
    );
    if (rows[0]) return toVault(rows[0]);

    const current = await this.readVault(vaultId);
    if (!current) throw new Error("Vault not found");
    throw new VersionConflict(current.version);
  }

  async deleteVault(vaultId: string): Promise<boolean> {
    const result = await this.#pool.query("DELETE FROM vaults WHERE vault_id = $1", [vaultId]);
    return (result.rowCount ?? 0) > 0;
  }

  async createHandover(
    token: string,
    envelope: Envelope,
    expiresAt: Date,
  ): Promise<HandoverRecord> {
    const { rows } = await this.#pool.query<HandoverRow>(
      `INSERT INTO handovers (token, envelope, expires_at)
       VALUES ($1, $2, $3)
       RETURNING token, envelope, expires_at, collected_at`,
      [token, envelope, expiresAt],
    );
    const row = rows[0]!;
    return {
      token: row.token,
      envelope: row.envelope,
      expiresAt: row.expires_at,
      collectedAt: row.collected_at,
    };
  }

  async collectHandover(token: string, now: Date): Promise<HandoverRecord | null> {
    const { rows } = await this.#pool.query<HandoverRow>(
      `UPDATE handovers
          SET collected_at = $2
        WHERE token = $1 AND collected_at IS NULL AND expires_at > $2
        RETURNING token, envelope, expires_at, collected_at`,
      [token, now],
    );
    const row = rows[0];
    if (!row) return null;
    return {
      token: row.token,
      envelope: row.envelope,
      expiresAt: row.expires_at,
      collectedAt: row.collected_at,
    };
  }

  async purgeExpired(now: Date): Promise<number> {
    const result = await this.#pool.query("DELETE FROM handovers WHERE expires_at <= $1", [now]);
    return result.rowCount ?? 0;
  }

  async close(): Promise<void> {
    await this.#pool.end();
  }
}
