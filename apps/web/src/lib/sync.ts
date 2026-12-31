/**
 * Client for the sync service.
 *
 * Everything here moves ciphertext. The passphrase and the derived key stay in
 * this process and are never sent, logged, or placed in a URL. The vault's
 * access key is the only credential the service sees, and it authorises storage
 * rather than decryption: holding it reveals nothing about a plan.
 */

import { isEnvelope } from "@iftomorrow/core";

export interface VaultCredentials {
  vaultId: string;
  accessKey: string;
}

export interface VaultState extends VaultCredentials {
  version: number;
}

export class SyncError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = "SyncError";
    this.status = status;
  }
}

/** Raised on 409. The caller must open both versions and merge locally. */
export class SyncConflict extends SyncError {
  readonly currentVersion: number;
  constructor(currentVersion: number) {
    super(409, "This plan was changed on another device");
    this.name = "SyncConflict";
    this.currentVersion = currentVersion;
  }
}

export type Fetcher = typeof fetch;

export interface SyncClientOptions {
  baseUrl: string;
  fetcher?: Fetcher;
}

function requireEnvelope(sealed: string): unknown {
  const parsed: unknown = JSON.parse(sealed);
  if (!isEnvelope(parsed)) {
    // Defence in depth: the service refuses this too, but a client should
    // never be the thing that tries to upload plaintext.
    throw new Error("Refusing to upload a value that is not a sealed envelope");
  }
  return parsed;
}

export class SyncClient {
  readonly #baseUrl: string;
  readonly #fetch: Fetcher;

  constructor(options: SyncClientOptions) {
    this.#baseUrl = options.baseUrl.replace(/\/+$/, "");
    this.#fetch = options.fetcher ?? globalThis.fetch.bind(globalThis);
  }

  async #request(path: string, init: RequestInit): Promise<Response> {
    const response = await this.#fetch(`${this.#baseUrl}${path}`, {
      ...init,
      headers: { "content-type": "application/json", ...init.headers },
    });
    if (response.status === 409) {
      const body = (await response.json()) as { currentVersion?: number };
      throw new SyncConflict(Number(body.currentVersion ?? 0));
    }
    if (!response.ok) {
      throw new SyncError(response.status, `Sync failed with status ${response.status}`);
    }
    return response;
  }

  /** Creates a vault from an already-sealed plan. The access key is returned once. */
  async createVault(sealed: string): Promise<VaultState> {
    const response = await this.#request("/v1/vaults", {
      method: "POST",
      body: JSON.stringify(requireEnvelope(sealed)),
    });
    const body = (await response.json()) as VaultState;
    return { vaultId: body.vaultId, accessKey: body.accessKey, version: body.version };
  }

  /** Fetches the stored envelope. It is returned sealed; opening it needs the passphrase. */
  async pull(credentials: VaultCredentials): Promise<{ sealed: string; version: number }> {
    const response = await this.#request(`/v1/vaults/${credentials.vaultId}`, {
      method: "GET",
      headers: { authorization: `Bearer ${credentials.accessKey}` },
    });
    const body = (await response.json()) as { version: number; envelope: unknown };
    return { sealed: JSON.stringify(body.envelope), version: body.version };
  }

  /** Uploads a new version. Throws SyncConflict if another device wrote first. */
  async push(state: VaultState, sealed: string): Promise<number> {
    const response = await this.#request(`/v1/vaults/${state.vaultId}`, {
      method: "PUT",
      headers: {
        authorization: `Bearer ${state.accessKey}`,
        "if-match": String(state.version),
      },
      body: JSON.stringify(requireEnvelope(sealed)),
    });
    const body = (await response.json()) as { version: number };
    return body.version;
  }

  async deleteVault(credentials: VaultCredentials): Promise<void> {
    await this.#request(`/v1/vaults/${credentials.vaultId}`, {
      method: "DELETE",
      headers: { authorization: `Bearer ${credentials.accessKey}` },
    });
  }

  /** Publishes a sealed handover and returns its single-use collection token. */
  async publishHandover(sealed: string): Promise<{ token: string; expiresAt: string }> {
    const response = await this.#request("/v1/handovers", {
      method: "POST",
      body: JSON.stringify(requireEnvelope(sealed)),
    });
    return (await response.json()) as { token: string; expiresAt: string };
  }

  async collectHandover(token: string): Promise<string> {
    const response = await this.#request(`/v1/handovers/${token}`, { method: "GET" });
    const body = (await response.json()) as { envelope: unknown };
    return JSON.stringify(body.envelope);
  }
}
