import { offers } from "./offers.js";
import { ontology, types, typeFor } from "./ontology.js";
import { normal, validDay, localDay, plus } from "./planner.js";
import { verifyPlanner, demoPlanner } from "./planner.js";
// The prompts, handover sections and rehearsal all share this catalogue.
export const topics = [
  [
    "voice",
    "Getting to know me",
    "How do I make choices?",
    "My name, how I say yes or no, how much time I need and what to ask before helping.",
    "communication speak talk choose choice choices preference consent yes no language words signals",
  ],
  [
    "first",
    "On arrival",
    "What should happen first?",
    "Who will introduce you? What should be ready before the usual carer leaves?",
    "arrive arrival start first introduction welcome change transition handover routine",
  ],
  [
    "morning",
    "Morning",
    "What makes a good morning?",
    "Waking up, clothes, personal preferences, and what I do independently.",
    "morning wake waking dress clothes wash bathroom shower",
  ],
  [
    "food",
    "Food & drink",
    "How do meals usually work?",
    "What I like and avoid. Where are the agreed food requirements? Never guess.",
    "food drink meal meals hungry eat eating dinner lunch breakfast tea water snack refuse refuses",
  ],
  [
    "day",
    "During the day",
    "Where do I need to be?",
    "School, work, transport, activities, times and what to do if arrangements change.",
    "day school work transport bus leave out activity appointment walk late taxi",
  ],
  [
    "comfort",
    "When things feel hard",
    "What helps when I am overwhelmed?",
    "Signs I might need a break, what I have said helps and what makes things harder.",
    "distress upset crying anxious sensory overwhelmed calm noise noisy panic distressed worried quiet help helps",
  ],
  [
    "evening",
    "Evening & overnight",
    "What helps at bedtime?",
    "What I enjoy before bed, overnight support arrangements and who is available.",
    "night overnight bed bedtime sleep evening sleeping dark",
  ],
  [
    "contacts",
    "Trusted people",
    "Who has agreed to step in?",
    "Name, role, safe contact details and availability. Include a backup who has agreed.",
    "call phone carer backup contact contacts who reach relative unavailable number",
  ],
  [
    "safety",
    "Important instructions",
    "Where is the current professional care plan?",
    "Location, version, who maintains it and who can answer questions. Do not copy prescriptions or create treatment instructions here.",
    "plan safety medication medicine allergy allergies emergency doctor professional instructions risk health",
  ],
  [
    "boundaries",
    "Privacy & boundaries",
    "What should a new carer check with me?",
    "What I want to keep private, how I ask for space, who can receive this guide and when to check again.",
    "boundaries permission share sharing private privacy respect space visitors",
  ],
  [
    "next",
    "If care changes",
    "What if the usual carer cannot return?",
    "Agreed longer-term contacts, services and where to find formal arrangements. Do not store passwords or access codes.",
    "longer future return hospital absent arrangements unavailable replacement permanent documents",
  ],
  [
    "joy",
    "Things that matter",
    "What makes a day feel like mine?",
    "A favourite story, hobby, tradition or small detail that a new person might miss.",
    "favourite favorite music joy story hobby fun happy enjoy interests",
  ],
];
export const cases = [
  [
    "A first visit",
    "You arrive and the usual carer has to leave in 15 minutes.",
    ["first", "voice", "boundaries", "contacts"],
  ],
  [
    "A day together",
    "You are covering the morning through to dinner.",
    ["morning", "food", "day", "joy"],
  ],
  [
    "A difficult moment",
    "The room is noisy and the person turns away from you.",
    ["voice", "comfort", "boundaries", "contacts"],
  ],
  [
    "Overnight cover",
    "The regular carer is staying in hospital tonight.",
    ["evening", "safety", "contacts", "morning"],
  ],
  [
    "A longer absence",
    "The family needs to arrange ongoing support.",
    ["next", "contacts", "safety", "boundaries"],
  ],
];
export const topic = (k) => topics.find((t) => t[0] === k);
export const today = () => new Date().toISOString().slice(0, 10);
export const blank = (name, author) => ({
  name,
  author,
  notes: {},
  kind: "plan",
});
export function demo() {
  const p = blank("Maya", "Maya and Jo");
  const answers = [
    "Speak to me directly. Show me two choices and wait. I point to the one I want. If I turn away, pause and ask again later.",
    "Say hello at the front door. Show me the photo of who is staying with me today. Put our plan on the kitchen board together.",
    "I like to open the curtains myself. Leave the blue towel on the chair and let me choose between two outfits.",
    "I like breakfast in the yellow bowl. If I push it away, ask whether I want the food on separate plates. Check my current food plan in the green folder.",
    "On Tuesday we walk to the library at 10. If it is closed, offer the park or a puzzle at home.",
    "When the room gets loud I sometimes cover my ears. Offer my headphones and show me the quiet room. Please do not touch my shoulders.",
    "",
    "Jo is my first contact. Sam has agreed to be the backup. Their numbers are on the family contact card by the kitchen board.",
    "The green folder is in the kitchen drawer. Jo keeps the signed care plan up to date. Check the version with Jo before using it.",
    "Knock and wait before coming into my room. Ask before sharing any part of this guide. I do not want people taking photographs.",
    "",
    "I love finding the moon before sunset. Ask me to show you my sketchbook if I feel like sharing.",
  ];
  topics.forEach(([k], i) => {
    if (answers[i]) p.notes[k] = { text: answers[i], date: today() };
  });
  p.planner = demoPlanner();
  p.offers = offers(
    [
      ["Ellis", "Pets", "07:00", "10:00", true],
      ["Sam", "Family", "07:00", "13:00", true],
      ["Robin", "Work", "09:00", "17:00", true],
      ["Ali", "Home", "16:00", "20:00", false],
    ].map(([name, area, start, end, trusted]) => ({
      name,
      area,
      start,
      end,
      trusted,
      when: "Daily",
    })),
  );
  p.circle = [
    {
      name: "Milo",
      type: "Pet",
      notes: {
        first: {
          text: "Let Milo come to you. His lead hangs next to the blue coat.",
          date: today(),
        },
        food: {
          text: "His usual food is in labelled portions by the kitchen door.",
          date: today(),
        },
        contacts: {
          text: "Jo has agreed to help. Ask Sam if Jo is unavailable. Our vet card is in the kitchen.",
          date: today(),
        },
      },
    },
    {
      name: "Mum",
      type: "Person",
      notes: {
        voice: {
          text: "Ring before visiting and let me choose my own shopping list.",
          date: today(),
        },
        contacts: {
          text: "Sam has offered to collect groceries if asked the day before.",
          date: today(),
        },
      },
    },
  ];
  p.planner.tasks[0].alternate = "Sam";
  p.planner.tasks[1].alternate = "Ellis";
  p.learning = true;
  for (const [i, t] of p.planner.tasks.entries()) {
    t.topic = [
      "food",
      "day",
      "day",
      "food",
      "day",
      "day",
      "day",
      "day",
      "contacts",
      "boundaries",
    ][i];
    t.learn = i < 4;
  }
  p.planner.tasks[2].instruction =
    "Ask the deputy to chair the call. The approved agenda and outstanding decisions are in the team workspace.";
  p.planner.tasks[2].reviewed = localDay();
  p.planner.tasks.push({
    instruction:
      "Check the renewal notice in the household folder and confirm the payment arrangement with the authorised contact.",
    reviewed: localDay(),
    title: "Review home insurance payment",
    area: "Finance",
    person: "Household bills",
    time: "14:00",
    minutes: 15,
    date: plus(localDay(), 1),
    repeat: "Monthly",
    urgent: true,
    done: "",
    backup: "Alex",
    state: "Asked",
    amount: 68,
    topic: "day",
    learn: false,
  });
  return p;
}
export const escapeHTML = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
export function search(query) {
  const words = [...new Set(query.toLowerCase().match(/[a-z]+/g) || [])];
  return topics
    .map(([id, , , , keywords]) => ({
      id,
      score: words.filter((w) => keywords.split(" ").includes(w)).length,
    }))
    .filter((r) => r.score)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((r) => r.id);
}
export function subset(plan, ids) {
  return {
    name: plan.name,
    author: plan.author,
    kind: "handover",
    ...(plan.type ? { type: plan.type } : {}),
    notes: Object.fromEntries(
      ids
        .filter((k) => topic(k) && plan.notes[k])
        .map((k) => [k, plan.notes[k]]),
    ),
  };
}
export function validate(p) {
  const valid = (x, n) => typeof x === "string" && x.trim() && x.length <= n;
  if (
    !p ||
    !valid(p.name, 48) ||
    !valid(p.author, 60) ||
    !["plan", "handover"].includes(p.kind) ||
    !p.notes ||
    Array.isArray(p.notes) ||
    typeof p.notes !== "object"
  )
    throw Error("Invalid plan");
  const clean = blank(p.name, p.author);
  clean.kind = p.kind;
  for (const [id, n] of Object.entries(p.notes)) {
    if (
      !topic(id) ||
      !valid(n?.text, 1600) ||
      typeof n.date !== "string" ||
      !/^\d{4}-\d\d-\d\d$/.test(n.date) ||
      !Number.isFinite(Date.parse(n.date))
    )
      throw Error("Invalid section");
    clean.notes[id] = { text: n.text, date: n.date };
  }
  if (p.kind === "plan" && p.offers !== undefined)
    clean.offers = offers(p.offers);
  if (p.kind === "plan" && p.check !== undefined) {
    if (
      !/^([01]\d|2[0-3]):[0-5]\d$/.test(p.check?.time) ||
      typeof p.check.time !== "string" ||
      !(p.check.last === "" || validDay(p.check.last))
    )
      throw Error("Invalid check-in");
    clean.check = { time: p.check.time, last: p.check.last };
  }
  if (p.kind === "plan" && p.drills !== undefined) {
    if (!Array.isArray(p.drills) || p.drills.length > 100)
      throw Error("Invalid history");
    clean.drills = p.drills.map((d) => {
      if (
        !valid(d?.name, 48) ||
        !validDay(d.day) ||
        typeof d.clear !== "boolean"
      )
        throw Error("Invalid drill");
      return { name: d.name, day: d.day, clear: d.clear };
    });
  }
  if (p.kind === "plan" && p.planner !== undefined)
    clean.planner = verifyPlanner(p.planner);
  if (p.kind === "handover" && p.routines !== undefined) {
    if (
      !Array.isArray(p.routines) ||
      p.routines.length > 80 ||
      !p.routines.every((t) => valid(t, 240))
    )
      throw Error("Invalid routine list");
    clean.routines = p.routines;
  }
  if (p.kind === "plan" && p.card !== undefined) {
    if (
      !valid(p.card.first, 100) ||
      typeof p.card.second !== "string" ||
      p.card.second.length > 100 ||
      !valid(p.card.review, 10)
    )
      throw Error("Invalid card");
    clean.card = {
      first: p.card.first,
      second: p.card.second,
      review: p.card.review,
    };
  }
  if (p.kind === "handover" && p.type !== undefined) {
    if (!types.includes(p.type)) throw Error("Invalid handover type");
    clean.type = p.type;
  }
  if (p.kind === "plan" && p.circle !== undefined) {
    if (!Array.isArray(p.circle) || p.circle.length > 24)
      throw Error("Circle too large");
    const names = new Set([normal(p.name)]);
    clean.circle = p.circle.map((x) => {
      if (
        !valid(x.name, 40) ||
        !types.includes(x.type) ||
        names.has(normal(x.name))
      )
        throw Error("Invalid profile");
      names.add(normal(x.name));
      const notes = validate({
        name: x.name,
        kind: "handover",
        author: p.author,
        notes: x.notes,
      }).notes;
      if (Object.keys(notes).some((k) => !ontology[x.type].includes(k)))
        throw Error("Invalid topic");
      return { name: x.name, type: x.type, notes };
    });
  }
  if (p.kind === "plan" && p.learning !== undefined) {
    if (typeof p.learning !== "boolean") throw Error("Invalid learning option");
    clean.learning = p.learning;
  }
  if (
    clean.planner?.tasks.some(
      (t) => t.topic && !ontology[typeFor(t.area)].includes(t.topic),
    )
  )
    throw Error("Invalid task relationship");
  return clean;
}
const enc = new TextEncoder();
const random = (n) => crypto.getRandomValues(new Uint8Array(n));
const encode = (bytes) =>
  btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join(""));
const decode = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
export async function keys(password, salt = random(16)) {
  if (password.length < 12 || salt.length !== 16)
    throw Error("Invalid key input");
  const base = await crypto.subtle.importKey(
    "raw",
    enc.encode(password),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  const key = await crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", iterations: 600000, salt },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
  return { key, salt };
}
export async function seal(plan, { key, salt }) {
  const iv = random(12);
  const data = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    enc.encode(JSON.stringify(validate(plan))),
  );
  return JSON.stringify({
    format:
      plan.offers ||
      plan.card ||
      plan.routines ||
      plan.planner?.tasks.some((t) => t.alternate) ||
      plan.circle ||
      plan.learning !== undefined ||
      plan.type ||
      plan.planner?.tasks.some((t) => t.topic)
        ? "IfTomorrow-3"
        : plan.planner
          ? "IfTomorrow-2"
          : "IfTomorrow-1",
    salt: encode(salt),
    iv: encode(iv),
    data: encode(new Uint8Array(data)),
  });
}
export async function openPlan(raw, password) {
  if (raw.length > 4000000) throw Error("Too large");
  const b = JSON.parse(raw);
  if (
    !["IfTomorrow-1", "IfTomorrow-2", "IfTomorrow-3"].includes(b.format) ||
    decode(b.iv).length !== 12
  )
    throw Error("Invalid file");
  const session = await keys(password, decode(b.salt));
  const plain = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: decode(b.iv) },
    session.key,
    decode(b.data),
  );
  return {
    session,
    plan: validate(JSON.parse(new TextDecoder().decode(plain))),
  };
}
