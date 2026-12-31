import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as ort from "onnxruntime-web/wasm";
import { encoder, anchors, rank } from "../dist/semantic.js";
test("real MiniLM model ranks pet and work examples", async () => {
  const run = await encoder(
    ort,
    readFileSync("dist/ai/vocab.txt", "utf8"),
    readFileSync("dist/ai/model_quantized.onnx"),
  );
  const refs = await run(anchors);
  const results = await run([
    "Feed my kitten",
    "Prepare a presentation for the team meeting",
  ]);
  assert.deepEqual(
    results.map((x) => rank(x, refs)[0].i),
    [1, 2],
  );
});
