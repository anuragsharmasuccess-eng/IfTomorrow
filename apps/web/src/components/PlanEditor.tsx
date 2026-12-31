import { useMemo, useState, type FormEvent } from "react";
import {
  LIMITS,
  ONTOLOGY,
  PROFILE_TYPES,
  TOPIC_IDS,
  addProfile,
  profiles,
  progressFor,
  removeProfile,
  writeNote,
  type Plan,
  type ProfileType,
  type TopicId,
} from "@iftomorrow/core";

import { TOPIC_TITLES } from "./PlanView.js";

/**
 * The writing prompt under each question.
 *
 * These matter as much as the questions. "What should someone know?" invites a
 * paragraph about the person; a prompt that asks for one concrete thing gets an
 * answer the next carer can act on at eight in the morning.
 */
const TOPIC_PROMPTS: Readonly<Record<TopicId, string>> = {
  voice: "How do they make a choice known, and how much time do they need?",
  first: "What should someone do in the first minute after arriving?",
  morning: "What happens first, and in what order?",
  food: "What is eaten and drunk, how is it served, and what is refused?",
  day: "What does an ordinary day look like between morning and evening?",
  comfort: "What helps when things feel hard, and what makes it worse?",
  evening: "How does the evening wind down, and what happens overnight?",
  contacts: "Who should be contacted, for what, and in which order?",
  safety: "Where are the current professional instructions kept?",
  boundaries: "What is private, and what must not be shared or discussed?",
  next: "What should happen if care needs to change for longer?",
  joy: "What do they look forward to?",
};

export interface PlanEditorProps {
  plan: Plan;
  /** Applies an edit. The caller re-seals and writes it, and may reject it. */
  onEdit: (next: Plan, description: string) => Promise<void> | void;
}

/**
 * Writing and changing answers.
 *
 * One answer at a time, saved on its own. These conversations happen in short
 * pieces and get interrupted, and a form that holds twelve answers until the end
 * loses eleven of them when somebody has to stop.
 */
export function PlanEditor({ plan, onEdit }: PlanEditorProps): JSX.Element {
  const people = useMemo(() => profiles(plan), [plan]);
  const [profileName, setProfileName] = useState(plan.name);
  const [openTopic, setOpenTopic] = useState<TopicId | null>(null);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [newProfile, setNewProfile] = useState({ name: "", type: "Pet" as ProfileType });

  const profile = people.find((entry) => entry.name === profileName) ?? people[0]!;
  const allowed = ONTOLOGY[profile.type];
  const progress = progressFor(profile);
  const inCircle = (plan.circle ?? []).some((entry) => entry.name === profile.name);

  function startEditing(topic: TopicId): void {
    setOpenTopic(topic);
    setDraft(profile.notes[topic]?.text ?? "");
    setError(null);
  }

  async function apply(next: Plan, description: string): Promise<void> {
    setBusy(true);
    setError(null);
    try {
      await onEdit(next, description);
      setOpenTopic(null);
      setDraft("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save");
    } finally {
      setBusy(false);
    }
  }

  async function saveAnswer(event: FormEvent): Promise<void> {
    event.preventDefault();
    if (!openTopic) return;
    try {
      const next = writeNote(plan, {
        profile: profile.name,
        type: profile.type,
        topic: openTopic,
        text: draft,
      });
      const cleared = draft.trim() === "";
      await apply(
        next,
        cleared
          ? `Removed “${TOPIC_TITLES[openTopic]}” from ${profile.name}’s guide.`
          : `Saved “${TOPIC_TITLES[openTopic]}” in ${profile.name}’s guide.`,
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save");
    }
  }

  async function createProfile(event: FormEvent): Promise<void> {
    event.preventDefault();
    try {
      const next = addProfile(plan, { name: newProfile.name, type: newProfile.type });
      setNewProfile({ name: "", type: "Pet" });
      await apply(next, `Added ${newProfile.name} to the circle.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not add that profile");
    }
  }

  async function deleteProfile(): Promise<void> {
    try {
      const { plan: next, routinesLeft } = removeProfile(plan, profile.name);
      const note =
        routinesLeft.length > 0
          ? ` ${routinesLeft.length} routine${routinesLeft.length === 1 ? "" : "s"} still name them and ${routinesLeft.length === 1 ? "was" : "were"} left in place.`
          : "";
      setProfileName(plan.name);
      await apply(next, `Removed ${profile.name}’s guide.${note}`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not remove that profile");
    }
  }

  return (
    <section className="panel">
      <h3>Write answers</h3>
      <p className="muted">
        Each answer is saved on its own, so you can stop at any point. A blank answer is
        better than a guess: leave it out and ask the person. Avoid passwords, door codes,
        account numbers and medical directions.
      </p>

      <label htmlFor="editor-profile">Profile</label>
      <select
        id="editor-profile"
        value={profileName}
        onChange={(event) => {
          setProfileName(event.target.value);
          setOpenTopic(null);
          setError(null);
        }}
      >
        {people.map((entry) => (
          <option key={entry.name} value={entry.name}>
            {entry.name} · {entry.type}
          </option>
        ))}
      </select>

      <p className="muted">
        {progress.answered} of {progress.total} questions answered for {profile.name}.
      </p>

      <ol className="questions">
        {TOPIC_IDS.filter((topic) => allowed.includes(topic)).map((topic) => {
          const note = profile.notes[topic];
          const isOpen = openTopic === topic;
          return (
            <li key={topic}>
              <div className="question">
                <div>
                  <strong>{TOPIC_TITLES[topic]}</strong>
                  {note ? (
                    <p>
                      {note.text}
                      <span className="muted"> · written {note.date}</span>
                    </p>
                  ) : (
                    <p className="muted">Not answered yet.</p>
                  )}
                </div>
                {!isOpen ? (
                  <button type="button" disabled={busy} onClick={() => startEditing(topic)}>
                    {note ? "Change" : "Answer"}
                  </button>
                ) : null}
              </div>

              {isOpen ? (
                <form onSubmit={(event) => void saveAnswer(event)}>
                  <label htmlFor={`answer-${topic}`}>{TOPIC_PROMPTS[topic]}</label>
                  <textarea
                    id={`answer-${topic}`}
                    value={draft}
                    rows={4}
                    maxLength={LIMITS.noteText}
                    autoFocus
                    onChange={(event) => setDraft(event.target.value)}
                  />
                  <p className="muted">
                    {draft.length} of {LIMITS.noteText} characters.
                    {note ? " Clearing the box removes this answer." : ""}
                  </p>
                  <div className="actions">
                    <button type="submit" disabled={busy}>
                      {busy ? "Saving…" : "Save this answer"}
                    </button>
                    <button
                      type="button"
                      className="secondary"
                      disabled={busy}
                      onClick={() => {
                        setOpenTopic(null);
                        setDraft("");
                      }}
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              ) : null}
            </li>
          );
        })}
      </ol>

      {inCircle ? (
        <div className="actions">
          <button type="button" className="secondary" disabled={busy} onClick={() => void deleteProfile()}>
            Remove {profile.name}&rsquo;s guide
          </button>
        </div>
      ) : null}

      <details>
        <summary>Add a profile</summary>
        <p className="muted">
          Someone or something else who depends on you. The questions change to suit the
          type. Up to {LIMITS.circle} in addition to {plan.name}.
        </p>
        <form onSubmit={(event) => void createProfile(event)}>
          <label htmlFor="profile-name">Name or alias</label>
          <input
            id="profile-name"
            type="text"
            value={newProfile.name}
            maxLength={LIMITS.profileName}
            required
            onChange={(event) => setNewProfile((current) => ({ ...current, name: event.target.value }))}
          />
          <label htmlFor="profile-type">Type</label>
          <select
            id="profile-type"
            value={newProfile.type}
            onChange={(event) =>
              setNewProfile((current) => ({ ...current, type: event.target.value as ProfileType }))
            }
          >
            {PROFILE_TYPES.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>
          <button type="submit" disabled={busy || newProfile.name.trim() === ""}>
            Add profile
          </button>
        </form>
      </details>

      {error ? (
        <p className="error" role="alert">
          {error}
        </p>
      ) : null}
    </section>
  );
}
