import * as ort from "./ai/ort.wasm.min.mjs";
import { encoder, anchors, rank } from "./semantic.js";
ort.env.wasm.wasmPaths = new URL("./ai/", import.meta.url).href;
let init;
async function start() {
  const [v, m] = await Promise.all(
    ["vocab.txt", "model_quantized.onnx"].map((name) =>
      fetch(new URL("./ai/" + name, import.meta.url)),
    ),
  );
  if (!v.ok || !m.ok) throw Error("Missing assets");
  return encoder(ort, await v.text(), new Uint8Array(await m.arrayBuffer()));
}
self.onmessage = async ({ data }) => {
  try {
    const embed = await (init ??= start());
    const refs = data.query ? data.items : anchors;
    const texts = data.query ? [data.query] : data.items;
    const vectors = [];
    const all = refs.concat(texts);
    for (let i = 0; i < all.length; i += 6)
      vectors.push(...(await embed(all.slice(i, i + 6))));
    self.postMessage(
      vectors
        .slice(refs.length)
        .map((v) => rank(v, vectors.slice(0, refs.length)).slice(0, 3)),
    );
  } catch {
    self.postMessage(null);
  }
};
