/**
 * On-device sentence embedding.
 *
 * A faithful port of dist/semantic.js. The numbers must come out the same, so
 * the tokenizer, the pooling and the ranking are kept byte-for-byte equivalent
 * rather than tidied up: a different vector is a different search result, and a
 * carer looking for "who feeds the dog" would get a different answer in each
 * edition.
 *
 * Nothing here reaches the network. The model and vocabulary are served from the
 * application's own origin, the session is created from bytes already in memory,
 * and no embedding is ever persisted.
 *
 * The ONNX runtime is injected rather than imported, which keeps this module
 * testable in Node against the real model — see test/semantic.test.ts, which
 * runs actual inference rather than a mock.
 */

/** The model's hidden size. MiniLM-L6-v2 produces 384 dimensions. */
export const DIMENSIONS = 384;

/**
 * Tokens per input, including [CLS] and [SEP].
 *
 * Short by modern standards, and deliberately so: these are routine titles and
 * short notes, and a longer window costs time on a phone for nothing. The
 * consequence is real and documented — distant parts of a long note are not
 * seen by the encoder.
 */
export const MAX_TOKENS = 64;

const CLS = 101;
const SEP = 102;
const UNKNOWN = 100;

/** The minimal surface of onnxruntime-web this module uses. */
export interface OrtLike {
  env: { wasm: { numThreads: number; wasmPaths?: string } };
  Tensor: new (
    type: "int64",
    data: BigInt64Array,
    dims: readonly number[],
  ) => unknown;
  InferenceSession: {
    create(
      model: Uint8Array,
      options?: { executionProviders?: string[] },
    ): Promise<OrtSession>;
  };
}

export interface OrtSession {
  run(feeds: Record<string, unknown>): Promise<Record<string, { data: Float32Array }>>;
}

export type Encode = (text: string) => number[];
export type Embed = (texts: readonly string[]) => Promise<Float32Array[]>;

/**
 * WordPiece, greedy longest-match-first.
 *
 * Accents are stripped and the text lowercased, matching the uncased vocabulary.
 * A word with no matching piece becomes [UNK] rather than being dropped, so the
 * position still occupies a token and the sentence does not quietly shorten.
 */
export function tokenizer(vocabulary: string): Encode {
  const vocab = new Map<string, number>(
    vocabulary.split(/\r?\n/).map((word, index) => [word, index]),
  );

  return (text: string): number[] => {
    const ids: number[] = [CLS];
    const words =
      text
        .normalize("NFD")
        .replace(/\p{M}/gu, "")
        .toLowerCase()
        .match(/[\p{L}\p{N}]+|[^\s]/gu) ?? [];

    for (const word of words) {
      let start = 0;
      let parts: number[] = [];
      while (start < word.length) {
        let end = word.length;
        while (end > start && !vocab.has((start ? "##" : "") + word.slice(start, end))) {
          end -= 1;
        }
        if (start === end) {
          parts = [UNKNOWN];
          break;
        }
        parts.push(vocab.get((start ? "##" : "") + word.slice(start, end))!);
        start = end;
      }
      ids.push(...parts);
      if (ids.length >= MAX_TOKENS - 1) break;
    }

    return ids.slice(0, MAX_TOKENS - 1).concat(SEP);
  };
}

/**
 * Builds an embedding function from a model and vocabulary.
 *
 * Single-threaded on purpose: cross-origin isolation is required for threaded
 * WASM, and demanding it of every host that serves this app would be a worse
 * trade than waiting a little longer on one core.
 */
export async function encoder(
  ort: OrtLike,
  vocabulary: string,
  model: Uint8Array,
): Promise<Embed> {
  ort.env.wasm.numThreads = 1;
  const session = await ort.InferenceSession.create(model, {
    executionProviders: ["wasm"],
  });
  const encode = tokenizer(vocabulary);

  return async (texts: readonly string[]): Promise<Float32Array[]> => {
    if (texts.length === 0) return [];

    const rows = texts.map(encode);
    const width = Math.max(...rows.map((row) => row.length));
    const ids = new BigInt64Array(rows.length * width);
    const mask = new BigInt64Array(ids.length);

    rows.forEach((row, rowIndex) => {
      row.forEach((token, position) => {
        ids[rowIndex * width + position] = BigInt(token);
        // Padding stays masked, so a short input in a batch with a long one is
        // not polluted by the padding positions.
        mask[rowIndex * width + position] = 1n;
      });
    });

    const tensor = (data: BigInt64Array): unknown =>
      new ort.Tensor("int64", data, [rows.length, width]);

    const output = await session.run({
      input_ids: tensor(ids),
      attention_mask: tensor(mask),
      token_type_ids: tensor(new BigInt64Array(ids.length)),
    });

    const hidden = output.last_hidden_state!.data;

    return rows.map((row, rowIndex) => {
      const vector = new Float32Array(DIMENSIONS);
      for (let token = 0; token < row.length; token += 1) {
        const base = (rowIndex * width + token) * DIMENSIONS;
        for (let dimension = 0; dimension < DIMENSIONS; dimension += 1) {
          vector[dimension]! += hidden[base + dimension]!;
        }
      }
      // Summing then normalising is equivalent to mean pooling then
      // normalising, and avoids a division per dimension.
      const norm = Math.hypot(...vector) || 1;
      return vector.map((value) => value / norm) as Float32Array;
    });
  };
}

/**
 * Category anchors, one per planner area, in the order of AREAS.
 *
 * Copied verbatim from 0.8.0. They are prompts, not training data: changing the
 * wording changes every suggestion the app makes, so they are pinned by a test
 * that checks the count and order against the shared schema.
 */
export const ANCHORS: readonly string[] = [
  "family care, take mum to hospital, school collection, child pickup, parent support",
  "feed the cat, walk the dog, care for pets and animals, veterinarian",
  "professional work meeting, office project, manager, team, presentation, colleagues, reports and deadlines",
  "look after the house, water plants, household chores, garden, mail and keys",
  "community activity, charity, club, volunteering, help a neighbour",
  "finance bill payment, monthly rent, mortgage, utilities direct debit, pay insurance premium",
];

export interface Ranked {
  /** Index into the reference vectors that were ranked. */
  i: number;
  /** Cosine similarity, in [-1, 1] for unit vectors. */
  score: number;
}

/** Cosine similarity against unit vectors, highest first. */
export function rank(vector: Float32Array, references: readonly Float32Array[]): Ranked[] {
  return references
    .map((reference, i) => {
      let score = 0;
      for (let index = 0; index < reference.length; index += 1) {
        score += reference[index]! * vector[index]!;
      }
      return { i, score };
    })
    .sort((a, b) => b.score - a.score);
}
