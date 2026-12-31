// Compact WordPiece encoder for short English commitments. Session and inputs stay local.
export function tokenizer(vocabulary) {
  const vocab = new Map(vocabulary.split(/\r?\n/).map((word, i) => [word, i]));
  return (text) => {
    const ids = [101];
    for (const word of text
      .normalize("NFD")
      .replace(/\p{M}/gu, "")
      .toLowerCase()
      .match(/[\p{L}\p{N}]+|[^\s]/gu) || []) {
      let start = 0,
        parts = [];
      while (start < word.length) {
        let end = word.length;
        while (
          end > start &&
          !vocab.has((start ? "##" : "") + word.slice(start, end))
        )
          end--;
        if (start === end) {
          parts = [100];
          break;
        }
        parts.push(vocab.get((start ? "##" : "") + word.slice(start, end)));
        start = end;
      }
      ids.push(...parts);
      if (ids.length >= 63) break;
    }
    return ids.slice(0, 63).concat(102);
  };
}
export async function encoder(ort, vocab, bytes) {
  ort.env.wasm.numThreads = 1;
  const model = await ort.InferenceSession.create(bytes, {
    executionProviders: ["wasm"],
  });
  const encode = tokenizer(vocab);
  return async (texts) => {
    const rows = texts.map(encode);
    const width = Math.max(...rows.map((row) => row.length));
    const ids = new BigInt64Array(rows.length * width);
    const mask = new BigInt64Array(ids.length);
    rows.forEach((row, i) =>
      row.forEach((token, j) => {
        ids[i * width + j] = BigInt(token);
        mask[i * width + j] = 1n;
      }),
    );
    const tensor = (data) =>
      new ort.Tensor("int64", data, [rows.length, width]);
    const out = await model.run({
      input_ids: tensor(ids),
      attention_mask: tensor(mask),
      token_type_ids: tensor(new BigInt64Array(ids.length)),
    });
    const x = out.last_hidden_state.data;
    return rows.map((row, i) => {
      const vec = new Float32Array(384);
      for (let t = 0; t < row.length; t++)
        for (let j = 0; j < 384; j++) vec[j] += x[(i * width + t) * 384 + j];
      const norm = Math.hypot(...vec) || 1;
      return vec.map((v) => v / norm);
    });
  };
}
export const anchors = [
  "family care, take mum to hospital, school collection, child pickup, parent support",
  "feed the cat, walk the dog, care for pets and animals, veterinarian",
  "professional work meeting, office project, manager, team, presentation, colleagues, reports and deadlines",
  "look after the house, water plants, household chores, garden, mail and keys",
  "community activity, charity, club, volunteering, help a neighbour",
  "finance bill payment, monthly rent, mortgage, utilities direct debit, pay insurance premium",
];
export function rank(v, refs) {
  return refs
    .map((r, i) => ({ i, score: r.reduce((s, n, k) => s + n * v[k], 0) }))
    .sort((a, b) => b.score - a.score);
}
