/**
 * Loads the live 0.8.0 modules so the 1.0 port can be tested against the real
 * implementation rather than a copied fixture. If 0.8.0 changes, these tests
 * fail, which is the point.
 */

export interface LegacyCore {
  topics: Array<[string, ...unknown[]]>;
  validate: (plan: unknown) => Record<string, unknown>;
  subset: (plan: unknown, ids: readonly string[]) => Record<string, unknown>;
  keys: (
    password: string,
    salt?: Uint8Array,
  ) => Promise<{ key: CryptoKey; salt: Uint8Array }>;
  seal: (plan: unknown, session: { key: CryptoKey; salt: Uint8Array }) => Promise<string>;
  openPlan: (
    raw: string,
    password: string,
  ) => Promise<{ session: unknown; plan: Record<string, unknown> }>;
}

export interface LegacyOntology {
  ontology: Record<string, string[]>;
  types: string[];
  typeFor: (area: string) => string;
  people: (plan: unknown) => Array<{ name: string; type: string; notes: unknown }>;
}

export interface LegacyPlanner {
  areas: string[];
  repeats: string[];
  states: string[];
  normal: (value: string) => string;
  plus: (day: string, count: number) => string;
  validDay: (value: unknown) => boolean;
}

const root = new URL("../../../../dist/", import.meta.url).href;

export const legacyCore = (await import(`${root}core.js`)) as LegacyCore;
export const legacyOntology = (await import(`${root}ontology.js`)) as LegacyOntology;
export const legacyPlanner = (await import(`${root}planner.js`)) as LegacyPlanner;
