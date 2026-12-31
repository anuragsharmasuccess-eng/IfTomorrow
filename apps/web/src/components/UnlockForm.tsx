import { useId, useState, type FormEvent } from "react";
import { MIN_PASSPHRASE, open, type Plan, type Session } from "@iftomorrow/core";

export interface UnlockFormProps {
  /** The sealed envelope to open: from browser storage or a chosen .ift file. */
  sealed: string;
  /**
   * Receives the opened plan, the envelope it came from, and the derived key.
   * The key is kept so later edits can be re-sealed without asking for the
   * passphrase again; it is non-extractable, so holding it exposes nothing.
   */
  onUnlocked: (plan: Plan, sealed: string, session: Session) => void;
}

/**
 * Passphrase entry.
 *
 * Deliberately plain. The passphrase is held in component state only for as
 * long as the submit handler runs, is never written to storage, never put in a
 * URL, and never sent anywhere: the key is derived in this browser.
 */
export function UnlockForm({ sealed, onUnlocked }: UnlockFormProps): JSX.Element {
  const fieldId = useId();
  const [passphrase, setPassphrase] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent): Promise<void> {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const opened = await open(sealed, passphrase);
      setPassphrase("");
      onUnlocked(opened.plan, sealed, opened.session);
    } catch (cause) {
      // Wrong passphrase and corrupt ciphertext are indistinguishable here, by
      // design. Saying which would tell an attacker whether a guess was close.
      setError(cause instanceof Error ? cause.message : "Could not open this plan");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="panel" onSubmit={(event) => void submit(event)}>
      <h2>Open your plan</h2>
      <p className="muted">
        Your passphrase unlocks this plan in your browser. It is never sent anywhere, and
        there is no way to reset it.
      </p>

      <label htmlFor={fieldId}>Passphrase</label>
      <input
        id={fieldId}
        type="password"
        value={passphrase}
        autoComplete="current-password"
        minLength={MIN_PASSPHRASE}
        required
        onChange={(event) => setPassphrase(event.target.value)}
      />

      <button type="submit" disabled={busy || passphrase.length < MIN_PASSPHRASE}>
        {busy ? "Opening…" : "Open my plan"}
      </button>

      {error ? (
        <p className="error" role="alert">
          {error}
        </p>
      ) : null}
    </form>
  );
}
