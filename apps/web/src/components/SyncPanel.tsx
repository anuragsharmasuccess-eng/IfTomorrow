import { useState } from "react";
import { SyncClient, SyncConflict, type VaultState } from "../lib/sync.js";

export interface SyncPanelProps {
  client: SyncClient;
  /** The currently open plan, still sealed. Only ciphertext leaves this device. */
  sealed: string | null;
  vault: VaultState | null;
  onVaultChange: (vault: VaultState | null) => void;
}

/**
 * Opt-in encrypted backup.
 *
 * Sync is a feature, not a dependency: the app works entirely without it, and
 * nothing is uploaded until someone chooses to. The service receives the sealed
 * envelope and the vault's access key, and neither reveals a plan.
 */
export function SyncPanel({ client, sealed, vault, onVaultChange }: SyncPanelProps): JSX.Element {
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function run(label: string, action: () => Promise<string>): Promise<void> {
    setBusy(true);
    setStatus(null);
    try {
      setStatus(await action());
    } catch (cause) {
      if (cause instanceof SyncConflict) {
        setStatus(
          `This plan was changed on another device (version ${cause.currentVersion}). ` +
            "Pull it, check the differences yourself, then save again. " +
            "Nothing was overwritten.",
        );
      } else {
        setStatus(cause instanceof Error ? `${label} failed: ${cause.message}` : `${label} failed`);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel">
      <h3>Encrypted backup</h3>
      <p className="muted">
        Optional. The backup service stores an encrypted copy it cannot read, and never
        receives your passphrase. Losing the passphrase still means losing the plan.
      </p>

      {vault ? (
        <p>
          Backing up to vault <code>{vault.vaultId.slice(0, 8)}…</code>, version {vault.version}.
        </p>
      ) : (
        <p className="muted">Not backed up.</p>
      )}

      <div className="actions">
        {!vault ? (
          <button
            type="button"
            disabled={busy || sealed === null}
            onClick={() =>
              void run("Creating the backup", async () => {
                const created = await client.createVault(sealed!);
                onVaultChange(created);
                return (
                  "Backup created. Store the access key somewhere safe: " +
                  "it is shown once and cannot be recovered."
                );
              })
            }
          >
            Create an encrypted backup
          </button>
        ) : (
          <>
            <button
              type="button"
              disabled={busy || sealed === null}
              onClick={() =>
                void run("Saving", async () => {
                  const version = await client.push(vault, sealed!);
                  onVaultChange({ ...vault, version });
                  return `Saved as version ${version}.`;
                })
              }
            >
              Save to backup
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                void run("Fetching", async () => {
                  const pulled = await client.pull(vault);
                  onVaultChange({ ...vault, version: pulled.version });
                  return `Fetched version ${pulled.version}. Open it with your passphrase to read it.`;
                })
              }
            >
              Fetch from backup
            </button>
          </>
        )}
      </div>

      {status ? <p role="status">{status}</p> : null}
    </section>
  );
}
