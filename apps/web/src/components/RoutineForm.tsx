import { useId, useState, type FormEvent } from "react";
import {
  AREAS,
  LIMITS,
  MINUTES,
  REPEATS,
  STATES,
  blankTask,
  type TaskDraft,
} from "@iftomorrow/core";

export interface RoutineFormProps {
  /** Omit to start a new routine. */
  initial?: TaskDraft;
  submitLabel: string;
  busy?: boolean;
  onSubmit: (draft: TaskDraft) => Promise<void> | void;
  onCancel: () => void;
}

/**
 * One routine.
 *
 * The fields are in the order somebody actually thinks in: what it is, who it
 * is for, when it happens, then who has agreed to it. Cover comes last because
 * it is the part people most often leave until they have asked.
 */
export function RoutineForm({
  initial,
  submitLabel,
  busy = false,
  onSubmit,
  onCancel,
}: RoutineFormProps): JSX.Element {
  const id = useId();
  const [draft, setDraft] = useState<TaskDraft>(() => initial ?? blankTask());
  const [error, setError] = useState<string | null>(null);

  function set<K extends keyof TaskDraft>(key: K, value: TaskDraft[K]): void {
    setDraft((current) => ({ ...current, [key]: value }));
    setError(null);
  }

  async function submit(event: FormEvent): Promise<void> {
    event.preventDefault();
    setError(null);
    try {
      await onSubmit(draft);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save this routine");
    }
  }

  const noCover = draft.backup.trim() === "";

  return (
    <form onSubmit={(event) => void submit(event)}>
      <label htmlFor={`${id}-title`}>What is it?</label>
      <input
        id={`${id}-title`}
        type="text"
        value={draft.title}
        maxLength={LIMITS.taskTitle}
        required
        onChange={(event) => set("title", event.target.value)}
      />

      <label htmlFor={`${id}-person`}>Who is it for?</label>
      <input
        id={`${id}-person`}
        type="text"
        value={draft.person}
        maxLength={LIMITS.alias}
        onChange={(event) => set("person", event.target.value)}
      />
      <p className="muted">
        A profile name, so the routine can be offered in that person&rsquo;s handover.
      </p>

      <label htmlFor={`${id}-area`}>Area</label>
      <select
        id={`${id}-area`}
        value={draft.area}
        onChange={(event) => set("area", event.target.value as TaskDraft["area"])}
      >
        {AREAS.map((area) => (
          <option key={area} value={area}>
            {area}
          </option>
        ))}
      </select>

      <div className="row">
        <div>
          <label htmlFor={`${id}-date`}>First date</label>
          <input
            id={`${id}-date`}
            type="date"
            value={draft.date}
            required
            onChange={(event) => set("date", event.target.value)}
          />
        </div>
        <div>
          <label htmlFor={`${id}-time`}>Start time</label>
          <input
            id={`${id}-time`}
            type="time"
            value={draft.time}
            required
            onChange={(event) => set("time", event.target.value)}
          />
        </div>
      </div>

      <div className="row">
        <div>
          <label htmlFor={`${id}-repeat`}>Repeats</label>
          <select
            id={`${id}-repeat`}
            value={draft.repeat}
            onChange={(event) => set("repeat", event.target.value as TaskDraft["repeat"])}
          >
            {REPEATS.map((repeat) => (
              <option key={repeat} value={repeat}>
                {repeat}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={`${id}-minutes`}>How long</label>
          <select
            id={`${id}-minutes`}
            value={String(draft.minutes)}
            onChange={(event) => set("minutes", Number(event.target.value) as TaskDraft["minutes"])}
          >
            {MINUTES.map((minutes) => (
              <option key={minutes} value={minutes}>
                {minutes} minutes
              </option>
            ))}
          </select>
        </div>
      </div>
      <p className="muted">
        The duration is what decides whether two routines clash, so an optimistic
        figure hides a real conflict.
      </p>

      <label htmlFor={`${id}-backup`}>Who has been asked to cover it?</label>
      <input
        id={`${id}-backup`}
        type="text"
        value={draft.backup}
        maxLength={LIMITS.alias}
        onChange={(event) => set("backup", event.target.value)}
      />

      <label htmlFor={`${id}-state`}>Have they agreed?</label>
      <select
        id={`${id}-state`}
        value={noCover ? "Unassigned" : draft.state}
        disabled={noCover}
        onChange={(event) => set("state", event.target.value as TaskDraft["state"])}
      >
        {STATES.map((state) => (
          <option key={state} value={state}>
            {state}
          </option>
        ))}
      </select>
      <p className="muted">
        Only <strong>Confirmed</strong> counts as covered anywhere in this app. Mark it
        confirmed once they have actually agreed, not when you have sent the message.
      </p>

      <label htmlFor={`${id}-alternate`}>Someone to ask next (optional)</label>
      <input
        id={`${id}-alternate`}
        type="text"
        value={draft.alternate ?? ""}
        maxLength={LIMITS.alias}
        onChange={(event) => set("alternate", event.target.value)}
      />
      <p className="muted">
        Never counted as cover. They are who you would contact if the first person
        cannot.
      </p>

      <label className="check">
        <input
          type="checkbox"
          checked={draft.urgent}
          onChange={(event) => set("urgent", event.target.checked)}
        />
        High priority: flag a gap here before the others.
      </label>

      <div className="actions">
        <button type="submit" disabled={busy || draft.title.trim() === ""}>
          {busy ? "Saving…" : submitLabel}
        </button>
        <button type="button" className="secondary" disabled={busy} onClick={onCancel}>
          Cancel
        </button>
      </div>

      {error ? (
        <p className="error" role="alert">
          {error}
        </p>
      ) : null}
    </form>
  );
}
