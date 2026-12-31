import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { ONTOLOGY, TOPIC_IDS, profiles, type Plan, type TopicId } from "@iftomorrow/core";

import { Assistant, MAX_RESULTS, SIMILARITY_THRESHOLD, type Match } from "../lib/assistant.js";
import { TOPIC_TITLES } from "./PlanView.js";

export interface AskPanelProps {
  plan: Plan;
  /** Supplied in tests. Defaults to a real worker on this origin. */
  assistant?: Assistant;
}

interface Record_ {
  kind: "note" | "routine";
  profile: string;
  heading: string;
  text: string;
  date?: string;
}

/** Everything in the plan that a question could be about. */
function records(plan: Plan): Record_[] {
  const items: Record_[] = [];

  for (const profile of profiles(plan)) {
    for (const topic of TOPIC_IDS) {
      if (!ONTOLOGY[profile.type].includes(topic)) continue;
      const note = profile.notes[topic as TopicId];
      if (!note) continue;
      items.push({
        kind: "note",
        profile: profile.name,
        heading: TOPIC_TITLES[topic],
        text: note.text,
        date: note.date,
      });
    }
  }

  for (const task of plan.planner?.tasks ?? []) {
    items.push({
      kind: "routine",
      profile: task.person,
      heading: task.title,
      text: `${task.title}. ${task.time} for ${task.minutes} minutes, ${task.repeat}.`,
    });
  }

  return items;
}

/**
 * Asking the plan a question.
 *
 * The honest framing matters more than the feature. This searches: it ranks
 * records the user already wrote and shows them unchanged, with the profile and
 * date attached. It does not generate an answer, summarise, or combine two notes
 * into advice — combining instructions is how a carer ends up acting on
 * something nobody actually wrote.
 *
 * It is also allowed to find nothing, and says so plainly. Returning the closest
 * thing it happened to have would be worse than useless to somebody deciding
 * what to do in a few minutes' time.
 */
export function AskPanel({ plan, assistant: injected }: AskPanelProps): JSX.Element {
  const items = useMemo(() => records(plan), [plan]);
  const assistantRef = useRef<Assistant | null>(null);
  const [question, setQuestion] = useState("");
  const [matches, setMatches] = useState<Match<Record_>[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (assistantRef.current === null) {
    assistantRef.current = injected ?? new Assistant();
  }

  useEffect(() => {
    const assistant = assistantRef.current;
    // Terminate the worker when this panel goes away, including on lock. The
    // plan's text was passed into it, so leaving it running would keep that
    // text alive in a thread the user believes they have closed.
    return () => assistant?.stop();
  }, []);

  async function ask(event: FormEvent): Promise<void> {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setMatches(null);
    try {
      setMatches(await assistantRef.current!.search(question, items, (item) => item.text));
    } catch (cause) {
      setError(
        cause instanceof Error
          ? `${cause.message}. Nothing was sent anywhere; the model runs on this device.`
          : "The on-device model is unavailable",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel">
      <h3>Ask this plan</h3>
      <p className="muted">
        Finds notes and routines you have already written. It does not write an answer,
        summarise, or combine two notes into advice. The model runs on this device and
        nothing is sent anywhere.
      </p>

      {items.length === 0 ? (
        <p className="muted">Nothing written yet to search.</p>
      ) : (
        <form onSubmit={(event) => void ask(event)}>
          <label htmlFor="ask-question">Your question</label>
          <input
            id="ask-question"
            type="text"
            value={question}
            placeholder="who feeds the dog"
            onChange={(event) => setQuestion(event.target.value)}
          />
          <button type="submit" disabled={busy || question.trim() === ""}>
            {busy ? "Looking…" : "Search this plan"}
          </button>
          <p className="muted">
            Searching {items.length} record{items.length === 1 ? "" : "s"}. The first
            question loads the model, which takes a moment and tens of megabytes.
          </p>
        </form>
      )}

      {matches !== null ? (
        matches.length === 0 ? (
          <p role="status">
            Nothing in this plan matched closely enough to show. That is a real answer:
            rather than offer the nearest thing, the search stays quiet. Try different
            words, or check whether the question has been written down yet.
          </p>
        ) : (
          <div role="status">
            <p className="muted">
              {matches.length} of at most {MAX_RESULTS}, ranked by similarity. These are
              your own words, shown unchanged.
            </p>
            {matches.map((match, index) => (
              <article className="preview" key={index}>
                <p>
                  <strong>{match.item.heading}</strong>
                  {match.item.profile.trim() !== "" ? (
                    <span className="muted"> · {match.item.profile}</span>
                  ) : null}
                  {match.item.date ? (
                    <span className="muted"> · written {match.item.date}</span>
                  ) : null}
                </p>
                <p>{match.item.text}</p>
                <p className="muted">
                  Similarity {match.score.toFixed(2)}. This is a ranking heuristic, not a
                  measure of whether the note answers your question.
                </p>
              </article>
            ))}
          </div>
        )
      ) : null}

      {error ? (
        <p className="error" role="alert">
          {error}
        </p>
      ) : null}

      <details>
        <summary>What this search can and cannot do</summary>
        <ul>
          <li>
            It compares meaning, so different words for the same thing usually match. It
            is uncalibrated: the cut-off of {SIMILARITY_THRESHOLD} was chosen by trying
            it, not derived.
          </li>
          <li>
            Long notes are truncated to their first 64 tokens before comparison, so a
            detail buried at the end of a long answer may be missed.
          </li>
          <li>
            A result&rsquo;s score shifts slightly depending on what it was compared
            alongside, so a borderline match can appear or disappear between searches.
          </li>
          <li>
            It cannot tell whether anybody is actually available, whether an instruction
            is still current, or whether a note is correct.
          </li>
        </ul>
      </details>
    </section>
  );
}
