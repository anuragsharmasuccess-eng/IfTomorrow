/**
 * The on-device assistant.
 *
 * Owns the worker's lifecycle and the rules about what counts as a match. Those
 * rules are here, not in the worker, so there is one readable place to check
 * what the app will and will not claim to have found.
 *
 * Three things it deliberately does not do:
 *
 *   - It does not generate text. It ranks records that already exist, and
 *     returns references to them. Nothing it shows was written by a model.
 *   - It does not persist embeddings. Vectors live for the length of a query.
 *   - It does not survive a lock. `stop()` terminates the worker, so an
 *     unlocked plan's contents are not left sitting in another thread.
 */

import { ANCHORS, type Ranked } from "./semantic.js";
import type { EmbedRequest, EmbedResponse } from "../workers/embed.worker.js";

/**
 * The similarity a result must reach to be shown, from 0.8.0.
 *
 * Uncalibrated: it was chosen by trying it, not derived. Too low and the app
 * presents unrelated notes as answers; too high and it finds nothing. It is
 * exported so a test can pin it, and documented as a heuristic wherever it is
 * described to a user.
 */
export const SIMILARITY_THRESHOLD = 0.28;

/** The most results shown for one question, from 0.8.0. */
export const MAX_RESULTS = 3;

/** How long to wait for the model before giving up and saying so. */
export const LOAD_TIMEOUT_MS = 60_000;

export interface Match<T> {
  item: T;
  score: number;
}

export type WorkerFactory = () => Worker;

/**
 * Where the model assets live, as an absolute URL.
 *
 * Resolved against the document, not against the worker script: a worker's own
 * location is its bundled chunk, which sits in a different directory in
 * development and in a production build.
 */
export function assetBase(): string {
  // Outside a browser — in tests — there is no document and no worker either.
  // A relative value is returned rather than throwing; the worker resolves it
  // against its own location, which is correct only when there is no document
  // to resolve against.
  if (typeof document === "undefined") return "ai/";
  return new URL("ai/", document.baseURI).href;
}

function defaultFactory(): Worker {
  return new Worker(new URL("../workers/embed.worker.ts", import.meta.url), {
    type: "module",
  });
}

export class Assistant {
  readonly #factory: WorkerFactory;
  readonly #threshold: number;
  readonly #assetBase: string;
  #worker: Worker | null = null;
  #nextId = 1;

  constructor(
    options: { factory?: WorkerFactory; threshold?: number; assetBase?: string } = {},
  ) {
    this.#factory = options.factory ?? defaultFactory;
    this.#threshold = options.threshold ?? SIMILARITY_THRESHOLD;
    this.#assetBase = options.assetBase ?? assetBase();
  }

  /** Whether a worker is currently running. */
  get running(): boolean {
    return this.#worker !== null;
  }

  /**
   * Terminates the worker.
   *
   * Called on lock and after an idle period. The plan's text was passed into
   * the worker, so leaving it running after the plan is locked would keep that
   * text alive in a thread the user believes they have closed.
   */
  stop(): void {
    this.#worker?.terminate();
    this.#worker = null;
  }

  async #ask(request: Omit<EmbedRequest, "id" | "assetBase">): Promise<Ranked[]> {
    this.#worker ??= this.#factory();
    const worker = this.#worker;
    const id = this.#nextId++;

    return new Promise<Ranked[]>((resolve, reject) => {
      const timer = setTimeout(() => {
        cleanup();
        // Terminate rather than leave a stuck worker holding the text.
        this.stop();
        reject(new Error("The on-device model took too long to load"));
      }, LOAD_TIMEOUT_MS);

      const onMessage = ({ data }: MessageEvent<EmbedResponse>): void => {
        if (data.id !== id) return;
        cleanup();
        if (data.ok) resolve(data.results);
        else reject(new Error(data.reason));
      };

      const onError = (): void => {
        cleanup();
        this.stop();
        reject(new Error("The on-device model could not be loaded"));
      };

      function cleanup(): void {
        clearTimeout(timer);
        worker.removeEventListener("message", onMessage);
        worker.removeEventListener("error", onError);
      }

      worker.addEventListener("message", onMessage);
      worker.addEventListener("error", onError);
      worker.postMessage({ ...request, id, assetBase: this.#assetBase } satisfies EmbedRequest);
    });
  }

  /**
   * Finds records related to a question.
   *
   * Returns at most three, each above the similarity threshold, each a
   * reference to a record the user already wrote. An empty result means the app
   * found nothing it is willing to call a match — which is a useful answer, and
   * better than the closest thing it happened to have.
   */
  async search<T>(
    question: string,
    items: readonly T[],
    describe: (item: T) => string,
  ): Promise<Match<T>[]> {
    if (question.trim() === "" || items.length === 0) return [];
    const ranked = await this.#ask({
      query: question,
      items: items.map(describe),
    });
    return ranked
      .filter((result) => result.score >= this.#threshold)
      .slice(0, MAX_RESULTS)
      .map((result) => ({ item: items[result.i]!, score: result.score }));
  }

  /**
   * Suggests which planner area a routine title belongs to.
   *
   * Returns null below the threshold. The caller presents this for a person to
   * accept or reject; a rejection is the signal worth having, and nothing is
   * saved without their action.
   */
  async suggestArea(title: string): Promise<{ index: number; score: number } | null> {
    if (title.trim() === "") return null;
    const ranked = await this.#ask({ query: title });
    const best = ranked[0];
    if (!best || best.score < this.#threshold) return null;
    return { index: best.i, score: best.score };
  }
}

/** The number of anchors must match the number of planner areas. */
export function anchorCount(): number {
  return ANCHORS.length;
}
