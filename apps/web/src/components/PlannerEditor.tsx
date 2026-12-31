import { useMemo, useState, type FormEvent } from "react";
import {
  DELAYS,
  LIMITS,
  MAX_TRIP_DAYS,
  addDays,
  addTask,
  markDone,
  removeTask,
  setCheckIn,
  setTrip,
  summarise,
  updateTask,
  type Plan,
  type TaskDraft,
} from "@iftomorrow/core";

import { RoutineForm } from "./RoutineForm.js";

export interface PlannerEditorProps {
  plan: Plan;
  onEdit: (next: Plan, description: string) => Promise<void> | void;
}

function toDraft(plan: Plan, index: number): TaskDraft {
  const task = plan.planner!.tasks[index]!;
  return {
    title: task.title,
    area: task.area,
    person: task.person,
    backup: task.backup,
    state: task.state,
    date: task.date,
    time: task.time,
    repeat: task.repeat,
    minutes: task.minutes,
    urgent: task.urgent,
    done: task.done,
    ...(task.alternate !== undefined ? { alternate: task.alternate } : {}),
    ...(task.topic !== undefined ? { topic: task.topic, learn: task.learn } : {}),
    ...(task.instruction !== undefined
      ? { instruction: task.instruction, reviewed: task.reviewed }
      : {}),
    ...(task.amount !== undefined ? { amount: task.amount } : {}),
    ...(task.cost !== undefined ? { cost: task.cost } : {}),
  };
}

/**
 * Routines, trips and check-ins.
 *
 * Cover status is shown as the word the plan actually stores — Confirmed, Asked,
 * Declined, Unassigned — rather than a tick or a colour. "Asked" and "Confirmed"
 * are the difference between hoping somebody will be there and knowing it, and
 * flattening them into one symbol is how a morning comes to look covered when
 * nobody has replied.
 */
export function PlannerEditor({ plan, onEdit }: PlannerEditorProps): JSX.Element {
  const tasks = useMemo(() => plan.planner?.tasks ?? [], [plan.planner]);
  const summary = useMemo(() => summarise(plan), [plan]);
  const [editing, setEditing] = useState<number | null>(null);
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const trip = plan.planner?.trip ?? null;
  const [tripDraft, setTripDraft] = useState(() => ({
    from: trip?.from ?? addDays(new Date().toISOString().slice(0, 10), 1),
    to: trip?.to ?? addDays(new Date().toISOString().slice(0, 10), 8),
    delay: (trip?.delay ?? 0) as (typeof DELAYS)[number],
    away: trip?.away ?? "",
  }));
  const [checkTime, setCheckTime] = useState(plan.check?.time ?? "09:30");

  async function apply(next: Plan, description: string): Promise<void> {
    setBusy(true);
    setError(null);
    try {
      await onEdit(next, description);
      setEditing(null);
      setAdding(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save");
      throw cause;
    } finally {
      setBusy(false);
    }
  }

  async function saveTrip(event: FormEvent): Promise<void> {
    event.preventDefault();
    try {
      await apply(setTrip(plan, tripDraft), "Saved the time away.");
    } catch {
      /* reported above */
    }
  }

  async function saveCheckIn(event: FormEvent): Promise<void> {
    event.preventDefault();
    try {
      await apply(
        setCheckIn(plan, { time: checkTime, last: plan.check?.last ?? "" }),
        "Saved the daily check-in.",
      );
    } catch {
      /* reported above */
    }
  }

  return (
    <section className="panel">
      <h3>Routines and time away</h3>
      <p className="muted">
        {summary.routines === 0
          ? "No routines yet. Add the ones somebody else would need to take over."
          : `${summary.routines} routine${summary.routines === 1 ? "" : "s"}, ${summary.uncovered} with nobody confirmed${summary.criticalUncovered > 0 ? `, ${summary.criticalUncovered} of them high priority` : ""}.`}
      </p>

      <ul className="routines">
        {tasks.map((task, index) => (
          <li key={`${task.title}-${index}`}>
            {editing === index ? (
              <RoutineForm
                initial={toDraft(plan, index)}
                submitLabel="Save changes"
                busy={busy}
                onCancel={() => setEditing(null)}
                onSubmit={async (draft) => {
                  await apply(updateTask(plan, index, draft), `Updated “${draft.title}”.`);
                }}
              />
            ) : (
              <>
                <div className="question">
                  <div>
                    <strong>{task.title}</strong>
                    {task.urgent ? <span className="flag"> high priority</span> : null}
                    <p className="muted">
                      {task.time} · {task.minutes} min · {task.repeat} from {task.date}
                      {task.person.trim() !== "" ? ` · for ${task.person}` : ""}
                    </p>
                    <p>
                      {task.backup.trim() === "" ? (
                        <span className="uncovered">Nobody asked yet</span>
                      ) : (
                        <>
                          {task.backup}:{" "}
                          <span className={task.state === "Confirmed" ? "covered" : "uncovered"}>
                            {task.state}
                          </span>
                        </>
                      )}
                      {task.alternate ? (
                        <span className="muted"> · ask {task.alternate} next</span>
                      ) : null}
                    </p>
                  </div>
                  <div className="actions">
                    <button type="button" disabled={busy} onClick={() => setEditing(index)}>
                      Change
                    </button>
                  </div>
                </div>
                <div className="actions">
                  <button
                    type="button"
                    className="secondary"
                    disabled={busy}
                    onClick={() => {
                      void apply(markDone(plan, index), `Marked “${task.title}” done.`).catch(
                        () => undefined,
                      );
                    }}
                  >
                    Mark done today
                  </button>
                  <button
                    type="button"
                    className="secondary"
                    disabled={busy}
                    onClick={() => {
                      void apply(removeTask(plan, index), `Removed “${task.title}”.`).catch(
                        () => undefined,
                      );
                    }}
                  >
                    Remove
                  </button>
                </div>
                {task.done !== "" ? (
                  <p className="muted">Last done {task.done}.</p>
                ) : null}
              </>
            )}
          </li>
        ))}
      </ul>

      {adding ? (
        <RoutineForm
          submitLabel="Add this routine"
          busy={busy}
          onCancel={() => setAdding(false)}
          onSubmit={async (draft) => {
            await apply(addTask(plan, draft), `Added “${draft.title}”.`);
          }}
        />
      ) : (
        <div className="actions">
          <button
            type="button"
            disabled={busy || tasks.length >= LIMITS.tasks}
            onClick={() => setAdding(true)}
          >
            Add a routine
          </button>
        </div>
      )}

      <details>
        <summary>Time away</summary>
        <p className="muted">
          Inclusive dates. The delay is a separate question — what if you came back
          late — and does not change what anyone has been asked to cover. If a trip
          actually runs longer, extend the dates. Up to {MAX_TRIP_DAYS} days.
        </p>
        <form onSubmit={(event) => void saveTrip(event)}>
          <div className="row">
            <div>
              <label htmlFor="trip-from">From</label>
              <input
                id="trip-from"
                type="date"
                value={tripDraft.from}
                required
                onChange={(event) =>
                  setTripDraft((current) => ({ ...current, from: event.target.value }))
                }
              />
            </div>
            <div>
              <label htmlFor="trip-to">To</label>
              <input
                id="trip-to"
                type="date"
                value={tripDraft.to}
                required
                onChange={(event) =>
                  setTripDraft((current) => ({ ...current, to: event.target.value }))
                }
              />
            </div>
          </div>

          <label htmlFor="trip-delay">What if you came back late?</label>
          <select
            id="trip-delay"
            value={String(tripDraft.delay)}
            onChange={(event) =>
              setTripDraft((current) => ({
                ...current,
                delay: Number(event.target.value) as (typeof DELAYS)[number],
              }))
            }
          >
            {DELAYS.map((delay) => (
              <option key={delay} value={delay}>
                {delay === 0 ? "No delay" : `${delay} day${delay === 1 ? "" : "s"} late`}
              </option>
            ))}
          </select>

          <label htmlFor="trip-away">A helper who is also away (optional)</label>
          <input
            id="trip-away"
            type="text"
            value={tripDraft.away}
            maxLength={LIMITS.alias}
            onChange={(event) =>
              setTripDraft((current) => ({ ...current, away: event.target.value }))
            }
          />

          <div className="actions">
            <button type="submit" disabled={busy}>
              Save the time away
            </button>
            {trip ? (
              <button
                type="button"
                className="secondary"
                disabled={busy}
                onClick={() => {
                  void apply(setTrip(plan, null), "Cleared the time away.").catch(() => undefined);
                }}
              >
                Clear
              </button>
            ) : null}
          </div>
        </form>
      </details>

      <details>
        <summary>Daily check-in</summary>
        <p className="muted">
          A time you intend to open the plan. <strong>Nothing watches this.</strong> There
          is no alert, no message and no escalation if a check-in is missed — the status
          only refreshes next time the plan is opened. It is a prompt for you, not a
          safety net.
        </p>
        <form onSubmit={(event) => void saveCheckIn(event)}>
          <label htmlFor="check-time">Time</label>
          <input
            id="check-time"
            type="time"
            value={checkTime}
            required
            onChange={(event) => setCheckTime(event.target.value)}
          />
          <div className="actions">
            <button type="submit" disabled={busy}>
              Save the check-in
            </button>
            {plan.check ? (
              <button
                type="button"
                className="secondary"
                disabled={busy}
                onClick={() => {
                  void apply(setCheckIn(plan, null), "Cleared the check-in.").catch(
                    () => undefined,
                  );
                }}
              >
                Clear
              </button>
            ) : null}
          </div>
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
