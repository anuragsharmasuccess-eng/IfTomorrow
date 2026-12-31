import { useMemo } from "react";
import { ONTOLOGY, TOPIC_IDS, type Plan, type TopicId } from "@iftomorrow/core";
import { conflictsOn, uncoveredOn } from "../lib/conflicts.js";

export const TOPIC_TITLES: Readonly<Record<TopicId, string>> = {
  voice: "Getting to know me",
  first: "On arrival",
  morning: "Morning",
  food: "Food & drink",
  day: "During the day",
  comfort: "When things feel hard",
  evening: "Evening & overnight",
  contacts: "Trusted people",
  safety: "Important instructions",
  boundaries: "Privacy & boundaries",
  next: "If care changes",
  joy: "Things that matter",
};

export interface PlanViewProps {
  plan: Plan;
  /** The day to assess, as YYYY-MM-DD. Passed in so the view is deterministic. */
  today: string;
}

function Notes({ notes, allowed }: { notes: Plan["notes"]; allowed: readonly TopicId[] }) {
  const written = TOPIC_IDS.filter((id) => allowed.includes(id) && notes[id]);
  if (written.length === 0) {
    return <p className="muted">No answers written yet.</p>;
  }
  return (
    <dl className="notes">
      {written.map((id) => (
        <div key={id}>
          <dt>{TOPIC_TITLES[id]}</dt>
          <dd>
            {notes[id]!.text}
            <span className="muted"> · recorded {notes[id]!.date}</span>
          </dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * Read-only view of an opened plan.
 *
 * Counts are shown as counts, never as a score. "Nine of twelve answered" is a
 * fact; "75% ready" would imply a safety judgement this app has no basis to
 * make, and someone might act on it.
 */
export function PlanView({ plan, today }: PlanViewProps): JSX.Element {
  const conflicts = useMemo(
    () => (plan.planner ? conflictsOn(plan.planner, today) : []),
    [plan.planner, today],
  );
  const uncovered = useMemo(
    () => (plan.planner ? uncoveredOn(plan.planner, today) : []),
    [plan.planner, today],
  );

  const answered = TOPIC_IDS.filter((id) => plan.notes[id]).length;

  return (
    <div className="plan">
      <header className="panel">
        <h2>{plan.name}</h2>
        <p className="muted">
          Written by {plan.author} · {answered} of {ONTOLOGY.Person.length} answers ·{" "}
          {plan.circle?.length ?? 0} other profiles
        </p>
      </header>

      {plan.planner ? (
        <section className="panel">
          <h3>Today, {today}</h3>

          {conflicts.length === 0 ? (
            <p className="muted">No double bookings found for today.</p>
          ) : (
            <ul className="conflicts">
              {conflicts.map((conflict, index) => (
                <li key={index} className={conflict.critical ? "critical" : undefined}>
                  <strong>{conflict.alias}</strong> is promised to two things at once:{" "}
                  {conflict.first.task.title} at {conflict.first.task.time} and{" "}
                  {conflict.second.task.title} at {conflict.second.task.time}. They overlap by{" "}
                  {conflict.overlap} minutes.
                  {conflict.critical ? " One of these is marked high priority." : ""}
                </li>
              ))}
            </ul>
          )}

          {uncovered.length > 0 ? (
            <p>
              {uncovered.length} {uncovered.length === 1 ? "routine has" : "routines have"} nobody
              confirmed.
            </p>
          ) : null}
        </section>
      ) : null}

      <section className="panel">
        <h3>{plan.name}</h3>
        <Notes notes={plan.notes} allowed={ONTOLOGY.Person} />
      </section>

      {plan.circle?.map((profile) => (
        <section className="panel" key={profile.name}>
          <h3>
            {profile.name} <span className="muted">· {profile.type}</span>
          </h3>
          <Notes notes={profile.notes} allowed={ONTOLOGY[profile.type]} />
        </section>
      ))}
    </div>
  );
}
