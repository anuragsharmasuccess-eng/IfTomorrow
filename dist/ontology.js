import { analyse, localDay, plus, normal } from "./planner.js";

// Typed relationships drive both the user journey and the analytics.
export const ontology = {
  Person: [
    "voice",
    "first",
    "morning",
    "food",
    "day",
    "comfort",
    "evening",
    "contacts",
    "safety",
    "boundaries",
    "next",
    "joy",
  ],
  Pet: [
    "first",
    "food",
    "day",
    "comfort",
    "evening",
    "contacts",
    "safety",
    "next",
  ],
  Team: ["first", "day", "contacts", "boundaries", "next"],
  Household: ["first", "day", "contacts", "boundaries", "next"],
};
export const types = Object.keys(ontology);
export const typeFor = (area) =>
  ({
    Pets: "Pet",
    Work: "Team",
    Community: "Team",
    Home: "Household",
    Finance: "Household",
  })[area] || "Person";
const labels = {
  Pet: {
    first: "Approaching safely",
    food: "Food & water",
    day: "Walks & routines",
    comfort: "Signs of distress",
    evening: "Overnight care",
    contacts: "Carer & vet contacts",
    safety: "Vet’s instructions",
    next: "Longer stays",
  },
  Team: {
    first: "First decision",
    day: "Deadlines & deliverables",
    contacts: "Deputy & escalation",
    boundaries: "Information boundaries",
    next: "Career notes & succession",
  },
  Household: {
    first: "First visit",
    day: "Home routine",
    contacts: "Trusted keyholder",
    boundaries: "Access boundaries",
    next: "Longer absence",
  },
};
export function adapt(list, type) {
  return list
    .filter(([id]) => ontology[type].includes(id))
    .map((t) => {
      if (type === "Person") return t;
      const name = labels[type][t[0]];
      return [
        t[0],
        name,
        "What should someone know about " + name.toLowerCase() + "?",
        type === "Team"
          ? "Use only approved handover details. Do not enter restricted work information."
          : "Describe the agreed routine and who can confirm it. Leave out passwords, codes and medical directions.",
        t[4],
      ];
    });
}
export function people(p) {
  const list = [
    { name: p.name, notes: p.notes, type: "Person" },
    ...(p.circle || []),
  ];
  for (const t of p.planner?.tasks || []) {
    if (
      t.person.trim() &&
      !list.some((x) => normal(x.name) === normal(t.person))
    )
      list.push({ name: t.person, notes: {}, type: typeFor(t.area) });
  }
  return list;
}
export function buildGraph(
  plan,
  from = localDay(),
  to = plus(from, 6),
  away = plan.planner?.trip || "",
) {
  const tasks = plan.planner?.tasks || [];
  const stats = analyse(tasks, from, to, away);
  const profiles = people(plan);
  const edges = [];
  const nodes = profiles.map((p, id) => {
    const matches = (t) => normal(t.person) === normal(p.name);
    const links = tasks.flatMap((t, i) => (matches(t) ? [i] : []));
    const events = stats.list.filter(matches);
    const gaps = events.filter((x) => x.reason);
    const needed = new Set(["first", "contacts"]);
    if (p.type === "Person") needed.add("voice");
    if (p.type === "Pet") needed.add("food");
    for (const i of links) {
      const t = tasks[i];
      edges.push(["profile:" + id, "dependsOn", "task:" + i]);
      if (t.backup.trim())
        edges.push([
          "task:" + i,
          t.state === "Confirmed" ? "confirmedBy" : "proposedFor",
          "helper:" + normal(t.backup),
        ]);
      if (t.alternate)
        edges.push([
          "task:" + i,
          "fallbackContact",
          "helper:" + normal(t.alternate),
        ]);
      if (t.topic && ontology[p.type].includes(t.topic)) {
        needed.add(t.topic);
        edges.push(["task:" + i, "needs", "note:" + id + ":" + t.topic]);
      }
    }
    for (const k of Object.keys(p.notes))
      edges.push(["profile:" + id, "hasNote", "note:" + id + ":" + k]);
    return {
      ...p,
      id,
      links,
      events,
      gaps,
      missing: [...needed].filter((k) => !p.notes[k]),
      needs: [...needed],
    };
  });
  return { nodes, edges, stats };
}

// Personal multinomial naive Bayes classifier. Refit from current explicitly
// labelled routines; removal or correction replaces the evidence immediately.
const tokens = (s) => [
  ...new Set(
    (s.toLowerCase().match(/[a-z]{3,}/g) || []).filter(
      (w) =>
        ![
          "the",
          "and",
          "every",
          "tomorrow",
          "daily",
          "for",
          "with",
          "from",
          "weekly",
          "today",
        ].includes(w),
    ),
  ),
];
const seed = {
  voice: "communicate speak choose choices signal yes no",
  first: "welcome arrive arrival introduce visit",
  food: "meal cook breakfast lunch food tea water eat feed dinner groceries",
  morning: "curtains wake dress morning wash shower",
  day: "school drive collection pickup bus appointment walk meeting office transport deadlines",
  comfort: "calm noise distress anxiety reassure headphones comfort",
  evening: "sleep overnight bedtime story bed evening",
  contacts: "phone contact call deputy backup coordinator",
  safety: "safety instructions care plan vet",
  boundaries: "permission consent boundaries private privacy",
  next: "long term replacement future absence",
  joy: "music hobby enjoy favourite games sketchbook",
};
export function train(plan) {
  const records = plan.learning
    ? (plan.planner?.tasks || []).filter((t) => t.learn && t.topic)
    : [];
  return {
    records,
    predict(title, type) {
      const keys = ontology[type],
        words = tokens(title);
      const examples = records.filter(
        (t) => keys.includes(t.topic) && typeFor(t.area) === type,
      );
      const rows = keys.map((k) => {
        const selected = examples.filter((t) => t.topic === k);
        const data = tokens(seed[k]).concat(
          ...selected.map((t) => tokens(t.title).flatMap((w) => [w, w, w])),
        );
        return { k, data, selected };
      });
      const vocab = new Set(rows.flatMap((r) => r.data)),
        known = words.filter((w) => vocab.has(w));
      if (!known.length) return null;
      const scores = rows
        .map(({ k, data, selected }) => {
          const score = known.reduce(
            (v, w) =>
              v +
              Math.log(
                (1 + data.filter((y) => y === w).length) /
                  (vocab.size + data.length),
              ),
            0,
          );
          const used = selected.filter((t) =>
            tokens(t.title).some((x) => known.includes(x)),
          );
          return {
            topic: k,
            score,
            used: used.length,
            terms: known.filter((w) => data.includes(w)),
          };
        })
        .sort((a, b) => b.score - a.score);
      return scores[0].terms.length && scores[0].score - scores[1].score > 0.08
        ? scores[0]
        : null;
    },
  };
}
