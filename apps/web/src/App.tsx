import { useCallback, useMemo, useState, type ChangeEvent } from "react";
import { LIMITS, isEnvelope, type Plan } from "@iftomorrow/core";

import { HandoverBuilder } from "./components/HandoverBuilder.js";
import { PlanView } from "./components/PlanView.js";
import { SyncPanel } from "./components/SyncPanel.js";
import { UnlockForm } from "./components/UnlockForm.js";
import { browserStore, envelopeFormat, readEnvelope } from "./lib/storage.js";
import { SyncClient, type VaultState } from "./lib/sync.js";

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? "";

/**
 * Offers a sealed file for download.
 *
 * The blob is built and revoked in this tab. Nothing is uploaded, and the
 * filename carries the profile name but never any note text.
 */
function downloadSealed(sealed: string, filename: string): void {
  const url = URL.createObjectURL(new Blob([sealed], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.rel = "noopener";
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

/** Today in the device's own calendar, as YYYY-MM-DD. */
function localDay(now = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function App(): JSX.Element {
  const store = useMemo(() => browserStore(), []);
  const client = useMemo(() => new SyncClient({ baseUrl: API_BASE_URL }), []);

  const [sealed, setSealed] = useState<string | null>(() => readEnvelope(store));
  const [plan, setPlan] = useState<Plan | null>(null);
  const [vault, setVault] = useState<VaultState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const onUnlocked = useCallback((opened: Plan, envelope: string) => {
    setPlan(opened);
    setSealed(envelope);
    setError(null);
  }, []);

  const lock = useCallback(() => {
    // Dropping the reference is not forensic erasure and the app says so
    // elsewhere, but it does clear the plan from view and from state.
    setPlan(null);
  }, []);

  async function chooseFile(event: ChangeEvent<HTMLInputElement>): Promise<void> {
    const file = event.target.files?.[0];
    if (!file) return;
    setError(null);
    if (file.size > LIMITS.envelopeBytes) {
      setError("That file is too large to be an IfTomorrow plan.");
      return;
    }
    const text = await file.text();
    try {
      if (!isEnvelope(JSON.parse(text))) throw new Error("not an envelope");
      setSealed(text);
      setPlan(null);
    } catch {
      setError("That file is not an IfTomorrow plan.");
    }
  }

  const format = sealed ? envelopeFormat(sealed) : null;

  return (
    <div className="app">
      <header className="masthead">
        <h1>IfTomorrow</h1>
        <p className="muted">
          See today&rsquo;s commitments, plan time away, and practise handovers together.
        </p>
      </header>

      <div className="notice">
        <strong>Preview.</strong> This is the 1.0 interface being built alongside the released
        app. Use fictional information. It reads plans created by the current version, and
        nothing is uploaded unless you ask for it.
      </div>

      {plan === null ? (
        <>
          {sealed ? (
            <>
              <UnlockForm sealed={sealed} onUnlocked={onUnlocked} />
              {format ? <p className="muted">Plan format: {format}</p> : null}
            </>
          ) : (
            <section className="panel">
              <h2>No plan on this browser</h2>
              <p className="muted">
                Open an exported <code>.ift</code> file to read it, or create a plan in the
                current released app first.
              </p>
            </section>
          )}

          <section className="panel">
            <h3>Open a plan file</h3>
            <input
              type="file"
              accept=".ift,application/json"
              onChange={(event) => void chooseFile(event)}
            />
            {error ? (
              <p className="error" role="alert">
                {error}
              </p>
            ) : null}
          </section>
        </>
      ) : (
        <>
          <div className="actions">
            <button type="button" onClick={lock}>
              Lock
            </button>
          </div>
          {notice ? (
            <p className="notice" role="status">
              {notice}
            </p>
          ) : null}
          <PlanView plan={plan} today={localDay()} />
          {plan.kind === "plan" ? (
            <HandoverBuilder
              plan={plan}
              onExport={(sealed, filename) => {
                downloadSealed(sealed, filename);
                setNotice(
                  `${filename} downloaded. Open it in a fresh browser with the new passphrase ` +
                    "before you rely on it.",
                );
              }}
            />
          ) : null}
          {API_BASE_URL ? (
            <SyncPanel
              client={client}
              sealed={sealed}
              vault={vault}
              onVaultChange={setVault}
            />
          ) : null}
        </>
      )}

      <footer className="masthead">
        <p>
          <strong>Anurag Sharma</strong> &middot; Concept creator and author of code &middot;{" "}
          <a
            href="https://www.linkedin.com/in/anuragsharmapro/"
            target="_blank"
            rel="noopener noreferrer"
          >
            LinkedIn
          </a>
        </p>
      </footer>
    </div>
  );
}
