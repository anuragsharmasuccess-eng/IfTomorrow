import { useState, type FormEvent } from "react";
import {
  LIMITS,
  MIN_PASSPHRASE,
  createPlan,
  deriveKey,
  seal,
  type Plan,
  type Session,
} from "@iftomorrow/core";

export interface NewPlanFormProps {
  onCreated: (plan: Plan, sealed: string, session: Session) => Promise<void> | void;
}

/**
 * Starting a plan.
 *
 * Nothing is written until this form is submitted, matching 0.8.0: somebody who
 * changes their mind halfway leaves nothing behind on the device.
 *
 * The passphrase has no reset and no recovery, so the form says so before it is
 * chosen rather than after. There is no "confirm passphrase" field because the
 * next thing that happens is unlocking with it, which is a better check than
 * typing it twice.
 */
export function NewPlanForm({ onCreated }: NewPlanFormProps): JSX.Element {
  const [name, setName] = useState("");
  const [author, setAuthor] = useState("");
  const [passphrase, setPassphrase] = useState("");
  const [acknowledged, setAcknowledged] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent): Promise<void> {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const plan = createPlan({ name: name.trim(), author: author.trim() });
      const session = await deriveKey(passphrase);
      const sealed = await seal(plan, session);
      setPassphrase("");
      await onCreated(plan, sealed, session);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not start a plan");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="panel" onSubmit={(event) => void submit(event)}>
      <h2>Start a plan</h2>
      <p className="muted">
        Use fictional information until you have read the privacy limits. Aliases are fine,
        and often better.
      </p>

      <label htmlFor="plan-name">Who is this plan about?</label>
      <input
        id="plan-name"
        type="text"
        value={name}
        maxLength={LIMITS.name}
        autoComplete="off"
        required
        onChange={(event) => setName(event.target.value)}
      />

      <label htmlFor="plan-author">Who is writing it?</label>
      <input
        id="plan-author"
        type="text"
        value={author}
        maxLength={LIMITS.author}
        autoComplete="off"
        required
        onChange={(event) => setAuthor(event.target.value)}
      />

      <label htmlFor="plan-passphrase">A passphrase for this plan</label>
      <input
        id="plan-passphrase"
        type="password"
        value={passphrase}
        autoComplete="new-password"
        minLength={MIN_PASSPHRASE}
        required
        onChange={(event) => setPassphrase(event.target.value)}
      />
      <p className="muted">
        At least {MIN_PASSPHRASE} characters. A few unrelated words are easier to remember
        and harder to guess than a short complicated one.
      </p>

      <label className="check">
        <input
          type="checkbox"
          checked={acknowledged}
          onChange={(event) => setAcknowledged(event.target.checked)}
        />
        I understand there is no way to reset this passphrase, and that losing it means
        losing the plan.
      </label>

      <button
        type="submit"
        disabled={
          busy ||
          !acknowledged ||
          name.trim() === "" ||
          author.trim() === "" ||
          passphrase.length < MIN_PASSPHRASE
        }
      >
        {busy ? "Creating…" : "Create my plan"}
      </button>

      {error ? (
        <p className="error" role="alert">
          {error}
        </p>
      ) : null}
    </form>
  );
}
