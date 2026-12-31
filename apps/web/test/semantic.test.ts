/**
 * Embedding tests, including real inference.
 *
 * The model test loads the actual 21.9 MiB quantised MiniLM from dist/ai and
 * runs it. A mocked encoder would prove the plumbing and nothing about whether
 * the port produces the same vectors as 0.8.0, which is the only thing that
 * matters: a different vector is a different search result.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import * as ort from "onnxruntime-web/wasm";

import { AREAS } from "@iftomorrow/core";
import {
  ANCHORS,
  DIMENSIONS,
  MAX_TOKENS,
  encoder,
  rank,
  tokenizer,
  type Embed,
} from "../src/lib/semantic.js";
import { Assistant, MAX_RESULTS, SIMILARITY_THRESHOLD, assetBase } from "../src/lib/assistant.js";
import type { EmbedRequest, EmbedResponse } from "../src/workers/embed.worker.js";

const AI = resolve(__dirname, "../../../dist/ai");
const vocabulary = readFileSync(resolve(AI, "vocab.txt"), "utf8");

describe("the tokenizer", () => {
  const encode = tokenizer(vocabulary);

  it("wraps every input in [CLS] and [SEP]", () => {
    const ids = encode("breakfast");
    assert.equal(ids[0], 101);
    assert.equal(ids[ids.length - 1], 102);
  });

  it("is case and accent insensitive, matching the uncased vocabulary", () => {
    assert.deepEqual(encode("Café"), encode("cafe"));
    assert.deepEqual(encode("WALK MILO"), encode("walk milo"));
  });

  it("splits an unknown word into word pieces rather than dropping it", () => {
    const ids = encode("unbelievably");
    assert.ok(ids.length > 3, "should produce several pieces");
    assert.equal(ids.includes(100), false, "a known word should not become [UNK]");
  });

  it("falls back to [UNK] for something with no matching piece", () => {
    // The uncased vocabulary covers CJK and Cyrillic, so those tokenize
    // normally. Emoji and historic scripts are what actually reach [UNK].
    assert.ok(encode("\u{1F642}").includes(100));
    assert.equal(encode("\u4e2d\u6587").includes(100), false);
  });

  it("never exceeds the token window", () => {
    const ids = encode("breakfast ".repeat(200));
    assert.ok(ids.length <= MAX_TOKENS, `${ids.length} tokens`);
    assert.equal(ids[ids.length - 1], 102, "[SEP] must survive truncation");
  });

  it("handles an empty string", () => {
    assert.deepEqual(encode(""), [101, 102]);
  });

  it("matches the 0.8.0 tokenizer exactly", async () => {
    const legacy = (await import(
      resolve(__dirname, "../../../dist/semantic.js").replace(/^/, "file://")
    )) as { tokenizer: (vocab: string) => (text: string) => number[] };
    const legacyEncode = legacy.tokenizer(vocabulary);
    const samples = [
      "Breakfast, two plates",
      "Walk Milo",
      "Standing order to the day centre",
      "Café visit with Grandad",
      "unbelievably long routine title ".repeat(10),
      "",
      "\u4e2d\u6587",
    ];
    for (const sample of samples) {
      assert.deepEqual(encode(sample), legacyEncode(sample), JSON.stringify(sample));
    }
  });
});

describe("ranking", () => {
  function unit(values: number[]): Float32Array {
    const vector = Float32Array.from(values);
    const norm = Math.hypot(...vector) || 1;
    return vector.map((value) => value / norm) as Float32Array;
  }

  it("scores an identical vector at 1", () => {
    const vector = unit([1, 2, 3]);
    assert.ok(Math.abs(rank(vector, [vector])[0]!.score - 1) < 1e-6);
  });

  it("scores an orthogonal vector at 0", () => {
    const [a, b] = [unit([1, 0]), unit([0, 1])];
    assert.ok(Math.abs(rank(a, [b])[0]!.score) < 1e-6);
  });

  it("orders highest first and keeps the original indices", () => {
    const query = unit([1, 0]);
    const results = rank(query, [unit([0, 1]), unit([1, 0]), unit([1, 1])]);
    assert.equal(results[0]!.i, 1);
    assert.equal(results[results.length - 1]!.i, 0);
  });
});

describe("the category anchors", () => {
  it("has one per planner area, in the same order", () => {
    assert.equal(ANCHORS.length, AREAS.length);
  });

  it("matches the 0.8.0 anchors word for word", async () => {
    const legacy = (await import(
      resolve(__dirname, "../../../dist/semantic.js").replace(/^/, "file://")
    )) as { anchors: string[] };
    assert.deepEqual([...ANCHORS], legacy.anchors);
  });
});

describe("real inference against the bundled model", () => {
  let embed: Embed;

  async function model(): Promise<Embed> {
    embed ??= await encoder(
      ort as never,
      vocabulary,
      new Uint8Array(readFileSync(resolve(AI, "model_quantized.onnx"))),
    );
    return embed;
  }

  it("produces unit vectors of the model's hidden size", async () => {
    const [vector] = await (await model())(["Walk Milo"]);
    assert.equal(vector!.length, DIMENSIONS);
    assert.ok(Math.abs(Math.hypot(...vector!) - 1) < 1e-4, "should be unit length");
  });

  it("ranks a pet routine and a work routine into the right areas", async () => {
    // The same assertion 0.8.0 makes, so a divergence in the port fails here.
    const run = await model();
    const references = await run([...ANCHORS]);
    const results = await run([
      "Feed my kitten",
      "Prepare a presentation for the team meeting",
    ]);
    assert.deepEqual(
      results.map((vector) => rank(vector, references)[0]!.i),
      [1, 2],
      "expected Pets then Work",
    );
  });

  it("agrees with the 0.8.0 encoder to within floating-point noise", async () => {
    const legacy = (await import(
      resolve(__dirname, "../../../dist/semantic.js").replace(/^/, "file://")
    )) as {
      encoder: (ort: unknown, vocab: string, bytes: Uint8Array) => Promise<Embed>;
    };
    const legacyEmbed = await legacy.encoder(
      ort,
      vocabulary,
      new Uint8Array(readFileSync(resolve(AI, "model_quantized.onnx"))),
    );
    const text = ["Breakfast, two plates"];
    const [ported] = await (await model())(text);
    const [original] = await legacyEmbed(text);
    for (let index = 0; index < DIMENSIONS; index += 1) {
      assert.ok(
        Math.abs(ported![index]! - original![index]!) < 1e-5,
        `dimension ${index} diverged`,
      );
    }
  });

  it("places related notes above the threshold and unrelated ones below", async () => {
    const run = await model();
    const notes = [
      "Milo has half a scoop of food twice a day and a walk after breakfast.",
      "The key safe code is kept with the district nurse.",
    ];
    const references = await run(notes);
    const [query] = await run(["who feeds the dog"]);
    const results = rank(query!, references);
    assert.equal(results[0]!.i, 0, "the feeding note should rank first");
    assert.ok(
      results[0]!.score >= SIMILARITY_THRESHOLD,
      `the related note scored ${results[0]!.score.toFixed(3)}, below the threshold`,
    );
  });

  it("shifts vectors slightly with batch composition, within a known bound", async () => {
    // A real property of the quantised model, not a port bug: int8 kernels
    // take a different path depending on batch shape, so a vector depends a
    // little on what it was embedded alongside. Measured at up to ~2.6e-2 per
    // dimension, which moved one example score from 0.639 to 0.651.
    //
    // 0.8.0 batches the same way and inherits the same behaviour, so this is
    // pinned rather than fixed. The bound is asserted so that a regression
    // making it materially worse fails here. The consequence is documented in
    // docs/ARCHITECTURE-1.0.md: a result sitting on the similarity threshold
    // can fall either side of it depending on its position in a list.
    const run = await model();
    const texts = ["one", "two", "three", "four", "five", "six", "seven"];
    const batched = await run(texts);
    const single = await run([texts[6]!]);

    let largest = 0;
    for (let index = 0; index < DIMENSIONS; index += 1) {
      largest = Math.max(largest, Math.abs(batched[6]![index]! - single[0]![index]!));
    }
    assert.ok(largest < 0.05, `batch variance grew to ${largest.toExponential(2)}`);
    assert.ok(largest > 0, "expected some variance; a zero here means the test is not measuring");
  });

  it("still ranks the right area despite that variance", async () => {
    // The variance matters only near the threshold. A clear match stays clear.
    const run = await model();
    const references = await run([...ANCHORS]);
    const alone = await run(["Feed my kitten"]);
    const padded = await run(["Feed my kitten", "a much longer unrelated routine title"]);
    assert.equal(rank(alone[0]!, references)[0]!.i, 1);
    assert.equal(rank(padded[0]!, references)[0]!.i, 1);
  });

});

describe("the assistant", () => {
  /** A worker stand-in that answers with fixed scores. */
  function stubWorker(answer: (request: EmbedRequest) => EmbedResponse): {
    factory: () => Worker;
    terminated: () => number;
    requests: EmbedRequest[];
  } {
    let terminations = 0;
    const requests: EmbedRequest[] = [];
    const listeners = new Map<string, Set<(event: unknown) => void>>();

    const worker = {
      postMessage(request: EmbedRequest) {
        requests.push(request);
        queueMicrotask(() => {
          for (const listener of listeners.get("message") ?? []) {
            listener({ data: answer(request) } as MessageEvent<EmbedResponse>);
          }
        });
      },
      addEventListener(type: string, listener: (event: unknown) => void) {
        if (!listeners.has(type)) listeners.set(type, new Set());
        listeners.get(type)!.add(listener);
      },
      removeEventListener(type: string, listener: (event: unknown) => void) {
        listeners.get(type)?.delete(listener);
      },
      terminate() {
        terminations += 1;
      },
    } as unknown as Worker;

    return { factory: () => worker, terminated: () => terminations, requests };
  }

  const notes = [
    { id: "food", text: "Half a scoop twice a day." },
    { id: "safety", text: "Key safe code with the nurse." },
    { id: "joy", text: "Loves the garden." },
  ];

  it("returns only results at or above the threshold", async () => {
    const stub = stubWorker(({ id }) => ({
      id,
      ok: true,
      results: [
        { i: 0, score: 0.9 },
        { i: 1, score: SIMILARITY_THRESHOLD },
        { i: 2, score: SIMILARITY_THRESHOLD - 0.001 },
      ],
    }));
    const assistant = new Assistant({ factory: stub.factory });
    const matches = await assistant.search("who feeds the dog", notes, (note) => note.text);
    assert.deepEqual(
      matches.map((match) => match.item.id),
      ["food", "safety"],
      "the result just below the threshold must be dropped",
    );
  });

  it("returns at most three results", async () => {
    const many = Array.from({ length: 10 }, (_, index) => ({ id: `n${index}`, text: "x" }));
    const stub = stubWorker(({ id }) => ({
      id,
      ok: true,
      results: many.map((_, i) => ({ i, score: 0.9 })),
    }));
    const assistant = new Assistant({ factory: stub.factory });
    const matches = await assistant.search("anything", many, (note) => note.text);
    assert.equal(matches.length, MAX_RESULTS);
  });

  it("returns nothing rather than the closest thing it had", async () => {
    const stub = stubWorker(({ id }) => ({
      id,
      ok: true,
      results: [{ i: 0, score: 0.1 }],
    }));
    const assistant = new Assistant({ factory: stub.factory });
    assert.deepEqual(await assistant.search("unrelated", notes, (note) => note.text), []);
  });

  it("sends the described text, never the record itself", async () => {
    const stub = stubWorker(({ id }) => ({ id, ok: true, results: [] }));
    const assistant = new Assistant({ factory: stub.factory });
    await assistant.search("question", notes, (note) => note.text);
    assert.deepEqual(stub.requests[0]!.items, notes.map((note) => note.text));
    assert.equal(JSON.stringify(stub.requests[0]).includes('"id":"food"'), false);
  });

  it("asks nothing for an empty question or an empty list", async () => {
    const stub = stubWorker(({ id }) => ({ id, ok: true, results: [] }));
    const assistant = new Assistant({ factory: stub.factory });
    assert.deepEqual(await assistant.search("   ", notes, (note) => note.text), []);
    assert.deepEqual(await assistant.search("question", [], () => ""), []);
    assert.equal(stub.requests.length, 0, "nothing should reach the worker");
  });

  it("declines to suggest an area below the threshold", async () => {
    const stub = stubWorker(({ id }) => ({ id, ok: true, results: [{ i: 1, score: 0.2 }] }));
    const assistant = new Assistant({ factory: stub.factory });
    assert.equal(await assistant.suggestArea("something vague"), null);
  });

  it("suggests an area above the threshold", async () => {
    const stub = stubWorker(({ id }) => ({ id, ok: true, results: [{ i: 1, score: 0.7 }] }));
    const assistant = new Assistant({ factory: stub.factory });
    assert.deepEqual(await assistant.suggestArea("Walk the dog"), { index: 1, score: 0.7 });
  });

  it("surfaces the reason when the model cannot be loaded", async () => {
    const stub = stubWorker(({ id }) => ({ id, ok: false, reason: "not available on this host" }));
    const assistant = new Assistant({ factory: stub.factory });
    await expect(assistant.search("question", notes, (note) => note.text)).rejects.toThrow(
      /not available on this host/,
    );
  });

  it("tells the worker where the model is, as an absolute URL", async () => {
    // A worker cannot work this out for itself: its own location is the
    // bundled chunk, which lives in a different directory in development and
    // in a production build.
    const stub = stubWorker(({ id }) => ({ id, ok: true, results: [] }));
    const assistant = new Assistant({
      factory: stub.factory,
      assetBase: "https://example.test/IfTomorrow/ai/",
    });
    await assistant.search("question", notes, (note) => note.text);
    assert.equal(stub.requests[0]!.assetBase, "https://example.test/IfTomorrow/ai/");
  });

  it("resolves the asset base without throwing when there is no document", () => {
    // This test environment has no document. A browser always does, and there
    // the value is absolute — asserted by the test above, which supplies one.
    assert.equal(assetBase(), "ai/");
  });

  it("terminates the worker on stop, so no plan text is left in a thread", async () => {
    const stub = stubWorker(({ id }) => ({ id, ok: true, results: [] }));
    const assistant = new Assistant({ factory: stub.factory });
    await assistant.search("question", notes, (note) => note.text);
    assert.equal(assistant.running, true);
    assistant.stop();
    assert.equal(assistant.running, false);
    assert.equal(stub.terminated(), 1);
  });
});
