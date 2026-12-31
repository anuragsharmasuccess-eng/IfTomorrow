import { useMemo, useState, type FormEvent } from "react";
import {
  MIN_PASSPHRASE,
  ONTOLOGY,
  TOPIC_IDS,
  deriveKey,
  previewHandover,
  profiles,
  routineSummaries,
  seal,
  type Plan,
  type TopicId,
} from "@iftomorrow/core";

import { TOPIC_TITLES } from "./PlanView.js";

export interface HandoverBuilderProps {
  plan: Plan;
  /** Receives the sealed handover and a suggested filename. */
  onExport: (sealed: string, filename: string) => void;
}

function filenameFor(name: string): string {
  const safe = name.replace(/[^\p{L}\p{N} _-]/gu, "").trim() || "handover";
  return `${safe} handover.ift`;
}

/**
 * Builds a selective handover.
 *
 * The design rule here is that nothing is implicit. Every note and every
 * routine is ticked individually, the preview shows exactly what the recipient
 * will be able to read, and anything that was asked for but cannot be included
 * is listed rather than quietly dropped — somebody believing they shared an
 * instruction they did not share is the failure that matters.
 */
export function HandoverBuilder({ plan, onExport }: HandoverBuilderProps): JSX.Element {
  const people = useMemo(() => profiles(plan), [plan]);
  const [profileName, setProfileName] = useState(people[0]?.name ?? plan.name);
  const [topics, setTopics] = useState<Set<TopicId>>(new Set());
  const [routines, setRoutines] = useState<Set<string>>(new Set());
  const [passphrase, setPassphrase] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const profile = people.find((entry) => entry.name === profileName) ?? people[0];
  const available = useMemo(
    () => (profile ? routineSummaries(plan, profile.name) : []),
    [plan, profile],
  );

  const preview = useMemo(() => {
    if (!profile) return null;
    try {
      return previewHandover(plan, {
        profile: profile.name,
        topics: [...topics],
        routines: [...routines].filter((summary) => available.includes(summary)),
      });
    } catch {
      return null;
    }
  }, [plan, profile, topics, routines, available]);

  function changeProfile(name: string): void {
    // Selections belong to a profile. Carrying them across would be the exact
    // mistake that attaches one person's notes to another's handover.
    setProfileName(name);
    setTopics(new Set());
    setRoutines(new Set());
    setConfirmed(false);
  }

  function toggle<T>(set: Set<T>, value: T, update: (next: Set<T>) => void): void {
    const next = new Set(set);
    if (next.has(value)) next.delete(value);
    else next.add(value);
    update(next);
    setConfirmed(false);
  }

  async function submit(event: FormEvent): Promise<void> {
    event.preventDefault();
    if (!preview || !profile) return;
    setBusy(true);
    setError(null);
    try {
      // A separate passphrase and a fresh salt: the recipient must never be
      // able to open the plan this came from.
      const sealed = await seal(preview.handover, await deriveKey(passphrase));
      setPassphrase("");
      setConfirmed(false);
      onExport(sealed, filenameFor(profile.name));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not create the file");
    } finally {
      setBusy(false);
    }
  }

  if (!profile) {
    return (
      <section className="panel">
        <h3>Hand over</h3>
        <p className="muted">This plan has no profiles to hand over.</p>
      </section>
    );
  }

  const allowed = ONTOLOGY[profile.type];
  const written = TOPIC_IDS.filter((id) => allowed.includes(id) && profile.notes[id]);
  const included = preview ? Object.keys(preview.handover.notes).length : 0;
  const nothingChosen = included === 0 && (preview?.handover.routines?.length ?? 0) === 0;

  return (
    <section className="panel">
      <h3>Hand over {profile.name}&rsquo;s guide</h3>
      <p className="muted">
        Tick only what this recipient needs. The profile name, your name and each note&rsquo;s
        date are included as well. Check every line for details you did not mean to share.
      </p>

      <label htmlFor="handover-profile">Profile</label>
      <select
        id="handover-profile"
        value={profileName}
        onChange={(event) => changeProfile(event.target.value)}
      >
        {people.map((entry) => (
          <option key={entry.name} value={entry.name}>
            {entry.name} · {entry.type}
          </option>
        ))}
      </select>

      <fieldset>
        <legend>Notes</legend>
        {written.length === 0 ? (
          <p className="muted">No answers written for this profile yet.</p>
        ) : (
          written.map((id) => (
            <label className="check" key={id}>
              <input
                type="checkbox"
                checked={topics.has(id)}
                onChange={() => toggle(topics, id, setTopics)}
              />
              {TOPIC_TITLES[id]}
            </label>
          ))
        )}
      </fieldset>

      {available.length > 0 ? (
        <fieldset>
          <legend>Routines</legend>
          {available.map((summary) => (
            <label className="check" key={summary}>
              <input
                type="checkbox"
                checked={routines.has(summary)}
                onChange={() => toggle(routines, summary, setRoutines)}
              />
              {summary}
            </label>
          ))}
        </fieldset>
      ) : null}

      {preview && preview.omitted.length > 0 ? (
        <div className="notice" role="status">
          <strong>Not included:</strong>{" "}
          {preview.omitted
            .map((entry) => `${TOPIC_TITLES[entry.topic]} (${entry.reason})`)
            .join(", ")}
        </div>
      ) : null}

      <details open={!nothingChosen}>
        <summary>What the recipient will read</summary>
        {nothingChosen ? (
          <p className="muted">Nothing selected yet.</p>
        ) : (
          <div className="preview">
            <p>
              <strong>{preview!.handover.name}</strong> · written by {preview!.handover.author}
            </p>
            {(Object.keys(preview!.handover.notes) as TopicId[]).map((id) => (
              <div key={id}>
                <strong>{TOPIC_TITLES[id]}</strong>
                <p>
                  {preview!.handover.notes[id]!.text}
                  <span className="muted"> · recorded {preview!.handover.notes[id]!.date}</span>
                </p>
              </div>
            ))}
            {preview!.handover.routines?.length ? (
              <ul>
                {preview!.handover.routines.map((summary) => (
                  <li key={summary}>{summary}</li>
                ))}
              </ul>
            ) : null}
          </div>
        )}
      </details>

      <form onSubmit={(event) => void submit(event)}>
        <label htmlFor="handover-passphrase">A new passphrase for this file</label>
        <input
          id="handover-passphrase"
          type="password"
          value={passphrase}
          autoComplete="new-password"
          minLength={MIN_PASSPHRASE}
          required
          onChange={(event) => setPassphrase(event.target.value)}
        />
        <p className="muted">
          Use a different passphrase from your plan&rsquo;s, and send it to the recipient
          separately from the file. Once they have it, the copy cannot be withdrawn: they can
          read, keep, copy or pass it on.
        </p>

        <label className="check">
          <input
            type="checkbox"
            checked={confirmed}
            onChange={(event) => setConfirmed(event.target.checked)}
          />
          I have checked the contents and have permission to make this copy.
        </label>

        <button
          type="submit"
          disabled={busy || nothingChosen || !confirmed || passphrase.length < MIN_PASSPHRASE}
        >
          {busy ? "Preparing…" : "Create the encrypted file"}
        </button>
      </form>

      {error ? (
        <p className="error" role="alert">
          {error}
        </p>
      ) : null}
    </section>
  );
}
