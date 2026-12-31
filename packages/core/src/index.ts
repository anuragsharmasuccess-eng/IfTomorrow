/**
 * @iftomorrow/core — the shared domain of IfTomorrow 1.0.
 *
 * This package holds everything both the browser and the server need to agree
 * on, and nothing either of them needs alone. It has no runtime dependencies
 * and no platform assumptions beyond Web Crypto, so the same build runs in a
 * browser, in Node and in a worker.
 *
 * The division of labour that the whole architecture rests on:
 *
 *   - Keys are derived and held in the client. The server never sees one.
 *   - Plans are sealed in the client. The server stores opaque envelopes.
 *   - Validation happens wherever a plan becomes plaintext, which is only ever
 *     in a client.
 *
 * A server that can read a plan is a different product with a different
 * regulatory position. Keep the boundary here.
 */

export {
  CIPHER,
  ENVELOPE_FORMATS,
  KDF,
  MIN_PASSPHRASE,
  deriveKey,
  detectFormat,
  fromBase64,
  isEnvelope,
  open,
  seal,
  toBase64,
  type Envelope,
  type EnvelopeFormat,
  type OpenedPlan,
  type Session,
} from "./envelope.js";

export {
  DELAYS,
  MAX_TRIP_DAYS,
  addTask,
  blankTask,
  markDone,
  removeTask,
  setCheckIn,
  setCover,
  setTrip,
  summarise,
  updateTask,
  type PlannerSummary,
  type TaskDraft,
  type TripDraft,
} from "./planner.js";

export {
  EditRejected,
  addProfile,
  clearNote,
  createPlan,
  progressFor,
  removeProfile,
  setAuthor,
  today,
  writeNote,
  type NewPlan,
  type NewProfile,
  type Progress,
  type WriteNote,
} from "./edit.js";

export {
  FORBIDDEN_IN_HANDOVER,
  HandoverRejected,
  buildHandover,
  findProfile,
  previewHandover,
  profiles,
  routineSummaries,
  type HandoverPreview,
  type HandoverSelection,
} from "./handover.js";

export {
  ValidationError,
  validatePlan,
  validatePlanner,
} from "./validate.js";

export {
  AREAS,
  CLOCK_PATTERN,
  DAY_PATTERN,
  LIMITS,
  MINUTES,
  ONTOLOGY,
  PROFILE_TYPES,
  REPEATS,
  STATES,
  TOPIC_IDS,
  TYPE_FOR_AREA,
  addDays,
  isCalendarDay,
  isDay,
  isProfileType,
  isTopicId,
  normaliseAlias,
  type Area,
  type CheckIn,
  type Clock,
  type Day,
  type Drill,
  type Minutes,
  type Note,
  type Plan,
  type Planner,
  type Profile,
  type ProfileType,
  type Repeat,
  type Task,
  type TaskState,
  type TopicId,
  type Trip,
  type WalletCard,
} from "./schema.js";
