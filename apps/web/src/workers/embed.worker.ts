/**
 * The embedding worker.
 *
 * Runs on the application's own origin, off the main thread, and is terminated
 * by the client after each use and whenever the plan is locked. Nothing it sees
 * is persisted, and it makes no request other than fetching the model and
 * vocabulary from this origin.
 *
 * It answers one message shape and returns ranked indices and scores. It does
 * not decide anything: thresholds and presentation belong to the caller, so the
 * rules about what counts as a match live in one readable place rather than
 * inside a worker.
 */

import * as ort from "onnxruntime-web/wasm";

import { ANCHORS, encoder, rank, type Embed, type Ranked } from "../lib/semantic.js";

export interface EmbedRequest {
  id: number;
  /**
   * Absolute URL of the directory holding the model assets.
   *
   * Supplied by the caller rather than derived here. A worker's own
   * `self.location` is its bundled script — `/assets/` in a production build and
   * `/src/workers/` in development — so resolving "./ai/" against it would look
   * for the model in the wrong place in both. The main thread knows where the
   * document is; the worker does not.
   */
  assetBase: string;
  /** Free text to compare. */
  query: string;
  /**
   * What to compare it against. Omit to compare against the category anchors,
   * which is how a routine title is matched to a planner area.
   */
  items?: string[];
}

export type EmbedResponse =
  | { id: number; ok: true; results: Ranked[] }
  | { id: number; ok: false; reason: string };

let ready: Promise<Embed> | null = null;

async function load(assetBase: string): Promise<Embed> {
  const base = new URL(assetBase, self.location.href);
  // The runtime's own WASM binaries sit alongside the model.
  ort.env.wasm.wasmPaths = base.href;

  const [vocabularyResponse, modelResponse] = await Promise.all([
    fetch(new URL("vocab.txt", base)),
    fetch(new URL("model_quantized.onnx", base)),
  ]);

  if (!vocabularyResponse.ok || !modelResponse.ok) {
    throw new Error("The on-device model is not available on this host");
  }

  return encoder(
    ort as never,
    await vocabularyResponse.text(),
    new Uint8Array(await modelResponse.arrayBuffer()),
  );
}

self.onmessage = async ({ data }: MessageEvent<EmbedRequest>): Promise<void> => {
  const { id, query, items, assetBase } = data;
  try {
    const embed = await (ready ??= load(assetBase));
    const references = items ?? [...ANCHORS];
    if (references.length === 0) {
      self.postMessage({ id, ok: true, results: [] } satisfies EmbedResponse);
      return;
    }

    // Batched in sixes, as 0.8.0 does: large enough to amortise the call,
    // small enough not to stall a phone on a long list.
    const vectors: Float32Array[] = [];
    const all = [...references, query];
    for (let index = 0; index < all.length; index += 6) {
      vectors.push(...(await embed(all.slice(index, index + 6))));
    }

    const queryVector = vectors[vectors.length - 1]!;
    const referenceVectors = vectors.slice(0, references.length);
    self.postMessage({
      id,
      ok: true,
      results: rank(queryVector, referenceVectors),
    } satisfies EmbedResponse);
  } catch (cause) {
    // The reason is reported so the interface can fall back to keyword search
    // and say why, rather than appearing to find nothing.
    self.postMessage({
      id,
      ok: false,
      reason: cause instanceof Error ? cause.message : "The model could not be loaded",
    } satisfies EmbedResponse);
  }
};
