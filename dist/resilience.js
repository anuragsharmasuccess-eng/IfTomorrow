import { analyse, localDay, plus, normal } from "./planner.js";
import { buildGraph } from "./ontology.js";
import { demo, escapeHTML as e } from "./core.js";

const unique = (rows, key) => new Set(rows.map(key).filter(Boolean)).size;
export function projection(
  tasks,
  days,
  trip = "",
  start = plus(localDay(), 1),
) {
  const s = analyse(tasks, start, plus(start, days - 1), trip);
  return {
    days,
    ...s,
    affected: unique(s.list, (t) => normal(t.person)),
    conflicts: unique(
      s.gaps.filter((t) => t.reason === "Overlap"),
      (t) => t.who,
    ),
    urgent: s.gaps.filter((t) => t.urgent).length,
    cost: s.gaps.reduce((v, t) => v + (t.cost || 0), 0),
    priced: s.gaps.filter((t) => t.cost !== undefined).length,
  };
}
export function readiness(plan, day = localDay()) {
  const { nodes, stats: s } = buildGraph(plan, day, plus(day, 6));
  const notes = nodes.flatMap((n) => Object.values(n.notes));
  const urgent = s.list.filter((t) => t.urgent);
  const recent = (d, n) => d >= plus(day, -n) && d <= day;
  const rows = [
    [
      "High-priority commitments covered",
      30,
      urgent.filter((t) => !t.reason).length,
      urgent.length,
      "now",
      "Review urgent cover",
    ],
    [
      "All commitments covered",
      20,
      s.covered,
      s.list.length,
      "trip",
      "Check availability",
    ],
    [
      "Contacts on your emergency card",
      15,
      Number(!!plan.card?.first) + Number(!!plan.card?.second),
      2,
      "card",
      "Review card",
    ],
    [
      "Essential care notes written",
      15,
      nodes.reduce((a, n) => a + n.needs.length - n.missing.length, 0),
      nodes.reduce((a, n) => a + n.needs.length, 0),
      "circle",
      "Review care guides",
    ],
    [
      "Profiles with a clear rehearsal in 90 days",
      10,
      nodes.filter((n) =>
        plan.drills?.some(
          (d) => d.name === n.name && d.clear && recent(d.day, 90),
        ),
      ).length,
      nodes.length,
      "practice",
      "Practise current guide",
    ],
    [
      "Notes updated in 90 days",
      10,
      notes.filter((x) => recent(x.date, 90)).length,
      notes.length,
      "circle",
      "Check instructions",
    ],
  ];
  const active = rows.filter((r) => r[3]);
  return {
    rows,
    score: Math.round(
      (100 * active.reduce((a, [, w, v, n]) => a + (w * v) / n, 0)) /
        active.reduce((a, r) => a + r[1], 0),
    ),
    urgent: urgent.filter((t) => t.reason).length,
  };
}
const paths = [
  [
    "Family & care",
    [
      [
        "Children",
        "Check who can collect a child and what they need to know.",
        "person:0",
        "Read Maya’s guide",
      ],
      [
        "Older relatives",
        "See how Mum likes to be supported and who can help with shopping.",
        "person:2",
        "Meet Mum",
      ],
      [
        "Pets",
        "Give a dog walker feeding and handling instructions without sharing family notes.",
        "person:1",
        "Meet Milo",
      ],
      [
        "Living alone",
        "Set a daily time to check in. Review a missed check-in when you open the app.",
        "checkin",
        "Try a check-in",
      ],
    ],
  ],
  [
    "Unexpected absence",
    [
      [
        "Medical emergency",
        "Prepare a contact card for a bystander. Emergency services must be contacted separately.",
        "card",
        "Prepare a card",
      ],
      [
        "Hospital stay",
        "Find urgent gaps, draft requests and record replies yourself.",
        "now",
        "Arrange cover",
      ],
      [
        "After a death",
        "Rehearse a lasting handover with a trusted person. Verification and any release must happen outside the app.",
        "run:4",
        "Practise a lasting handover",
      ],
      [
        "Carer workload",
        "See who is double-booked and test losing your busiest backup.",
        "stress",
        "Test backup capacity",
      ],
    ],
  ],
  [
    "Work, travel & home",
    [
      [
        "Professional handover",
        "See which meetings and decisions still need someone. Draft a request for a colleague.",
        "request:2",
        "Draft a work request",
      ],
      [
        "Financial commitments",
        "Add a payment deadline and estimated cost of missed cover. Keep bank details out.",
        "bill",
        "Try a bill reminder",
      ],
      [
        "Holidays & delays",
        "Test an extended trip and mark anyone travelling with you as unavailable.",
        "trip",
        "Plan time away",
      ],
      [
        "Knowledge preservation",
        "See what a new carer could learn from your notes. Ask about Maya’s breakfast.",
        "ask",
        "Ask AI",
      ],
    ],
  ],
];
export function landing(has, b, tag) {
  return `<section class="intro welcome"><div>${tag("IfTomorrow · Personal resilience")}
 <h1>${has ? "Welcome <em>back.</em>" : "Who steps in <em>if you can’t?</em>"}</h1>
 <p>${has ? "Your plan is saved in this browser. Unlock it to check who needs support and what’s changed." : "Make a plan for the people who count on you. Decide who can help and what they’ll need to know."}</p>
 <div class="actions">${b(has ? "unlock" : "create", has ? "Open my plan" : "Start my resilience plan", "primary")}${b("walk:0", "Explore a demo", "textlink")}</div>
 <small>${has ? "Your passphrase unlocks this plan." : "Start with one person. No account needed."}</small></div>
 <div class="story"><img src="valley.svg" alt="Two people following a path towards home at sunset"></div></section>
 <section class="promise" aria-label="How IfTomorrow helps"><div><h3>Who relies on you?</h3><p>Start with a person and a routine, like taking Mum shopping.</p></div><div><h3>Who could help?</h3><p>Find a trusted backup and check that the timing works.</p></div><div><h3>What if plans change?</h3><p>Test an absence and share just the instructions each helper needs.</p></div></section>`;
}
export function examples(has, b, tag) {
  return `<div class="exploreMore">${b("home", "Back to home", "quiet")}
 <div class="how"><div>${tag("Fictional example")}<h2>What if you were away tomorrow?</h2><p>Try changing who walks Milo and see how many gaps you can close.</p>${b("demo", "Explore the daily dashboard", "primary")}</div><div><div id="sample">${example(1, false, b)}</div>${b("tour:1", "Simulate tomorrow", "quiet")}</div></div>
 <section class="journeys" id="journeys">${tag("Explore a fictional care circle")}<h2>Who would you worry about first?</h2><p>Choose a situation to try it with Maya’s family. Each opens a fresh example.</p>
<div class="choices">${paths.map(([name, items], i) => `<details ${i === 0 ? "open" : ""}><summary>${name}</summary>${items.map(([title, desc, , cta], j) => `<div><strong>${title}</strong><p>${desc}</p>${b("path:" + i + "-" + j, cta, "outline")}</div>`).join("")}</details>`).join("")}</div></section>
</div>`;
}
export function example(days, fixed, b) {
  const tasks = demo().planner.tasks;
  if (fixed) tasks[1].backup = "Ellis";
  const s = projection(tasks, days);
  return `<div class="sampletop"><b>Maya’s family</b><small>Interactive example</small></div><div class="switcher">${[1, 7, 30].map((d) => b("sample:" + d + (fixed ? "y" : ""), d === 1 ? "Tomorrow" : d + " days", d === days ? "here" : "quiet")).join("")}</div>
<p>${fixed ? "Ellis takes Milo’s walk. Jo can now help Maya with breakfast." : "Jo is booked twice. Maya needs breakfast at 08:00 and Milo needs a walk at 08:15."}</p><div class="sampletop"><strong>${s.gaps.length} of ${s.list.length} visits or tasks uncovered</strong>${b("sample:" + days + (fixed ? "" : "y"), fixed ? "Undo change" : "Try Ellis for Milo", "outline")}</div>`;
}
export function route(arg) {
  const [i, j] = arg.split("-");
  return paths[i][1][j][2];
}
export function report(plan, days, b, tag) {
  const { tasks = [], trip } = plan.planner || {};
  const runs = [1, 7, 30].map((d) => projection(tasks, d, trip || ""));
  const s = runs.find((r) => r.days === days);
  const group = [...new Map(s.priority.map((t) => [t.i, t.i])).keys()].map(
    (i) => s.priority.find((x) => x.i === i),
  );
  const r = readiness(plan),
    drill = plan.drills?.[0];
  return `<section class="review">${tag("Simulate my absence · starts tomorrow")}<h2>Who needs a backup?</h2>
 <p>Compare the same commitments over three periods. Each repeat counts separately. A named helper only counts when you record agreement and the schedule works.</p>
 <div class="compare">${runs.map((x) => `<button data-go="sim:${x.days}" aria-pressed="${days === x.days}"><span>${x.days === 1 ? "Tomorrow" : x.days + " days"}</span><strong>${x.gaps.length} gaps</strong>${x.urgent} urgent<br>${x.affected} affected¹<br>${x.conflicts} helpers double-booked</button>`).join("")}</div>
 <small>¹ Distinct named people, groups and pets with commitments. Uses saved time away. All times are local.</small>
 <h3>${days === 1 ? "Tomorrow" : days + " days"} · ${s.covered} of ${s.list.length} commitments covered</h3>
 <p>${s.priced ? "£" + s.cost.toFixed(2) + " estimated for " + s.priced + " of " + s.gaps.length + " uncovered commitments." : "No costs supplied for gaps."} ${s.gaps.length ? "Open a task to add an estimate." : ""}</p>
 ${group.length ? `<h3>What to fix first</h3><p>Start with priority gaps. Record a reply only after speaking to the person. Changes apply to every repeat.</p>` : "<p>" + (s.list.length ? "No scheduling gaps found. Check that helpers have instructions." : "Add a routine to test this period.") + "</p>"}
 ${group.map((t) => `<div class="issue"><div><b>${t.urgent ? "Priority · " : ""}${e(t.title)}</b><p>${t.day} · ${t.time} · ${s.gaps.filter((x) => x.i === t.i).length} uncovered</p>${e(t.backup) || "No helper"} · ${{ Overlap: "double-booked", Asked: "awaiting reply", Away: "away", Unassigned: "choose a backup", Declined: "declined" }[t.reason]}${t.alternate ? " · Alternative available to ask: " + e(t.alternate) : " · No second contact listed"}</div><div>${b("task:" + t.i, "Review task", "outline")}${t.alternate ? b("fallback:" + t.i, "Draft for " + e(t.alternate), "quiet") : t.backup && t.state !== "Declined" ? b("request:" + t.i, "Draft request", "quiet") : ""}${t.alternate ? b("assign:" + t.i, "Record alternative’s reply", "quiet") : ""}</div></div>`).join("")}
 <div class="row">${b(days === 1 ? "brief:sim" : "brief:horizon" + days, "Draft handovers")}${b("capture", "Find tasks with AI", "primary")}${b("trip", "Change dates or helpers")}${b("run:4", "Rehearse a lasting handover")}</div>
 <section class="index">${tag("Personal Resilience Index · next 7 days including today")}<h2>${r.score} / 100</h2><p>${r.urgent} high-priority commitments lack cover. This experimental score measures planning progress. It cannot predict safety. Weights are redistributed for unavailable measures.</p>
 ${r.rows.map(([title, w, v, n, go, cta]) => `<div class="issue"><div><b>${title}</b> · ${w}% weight<br>${n ? v + " of " + n : "No data"}</div>${b(go, cta, "outline")}</div>`).join("")}
 <p>${drill ? "Latest rehearsal for " + e(drill.name) + " on " + drill.day + (drill.clear ? " · clear" : " · needs follow-up") : "No recorded rehearsal yet."}</p>${b("insights", "Explore dependencies and AI")}</section></section>`;
}

export function scenarios(b, start = "") {
  return `<div class="routes">${[
    [
      "sim:1",
      "If I’m suddenly unavailable",
      "Find urgent gaps and arrange cover for tomorrow.",
    ],
    ["trip", "If I go on holiday", "Plan dates, backups and a delayed return."],
    [
      "legacy",
      "If I die",
      "Prepare private instructions for each trusted person.",
    ],
  ]
    .map(([key, title, desc], i) =>
      b(
        start ? start + i + "-0" : key,
        `<strong>${title}</strong><span>${desc}</span>`,
        "route",
      ),
    )
    .join("")}</div>`;
}
const money = (n) =>
  n.toLocaleString("en-GB", { style: "currency", currency: "GBP" });
export function kpis(plan, b, tag) {
  const day = localDay(),
    { stats: s, nodes } = buildGraph(plan),
    r = readiness(plan, day);
  const drill = plan.drills?.[0];
  const bills = projection(
    plan.planner?.tasks || [],
    30,
    plan.planner?.trip || "",
    day,
  ).list.filter((x) => x.area === "Finance");
  const late =
    plan.check &&
    plan.check.last !== day &&
    new Date().toTimeString().slice(0, 5) >= plan.check.time;
  const metrics = [
    [r.score + "/100", "Resilience index", "sim:7"],
    [
      nodes.filter((n) => n.type === "Person").length,
      "People in care circle",
      "circle",
    ],
    [unique(s.list, (t) => t.i), "Active responsibilities", "all"],
    [
      s.list.length ? Math.round((100 * s.covered) / s.list.length) + "%" : "—",
      "Confirmed, clash-free cover",
      "sim:7",
    ],
    [s.list.filter((t) => t.urgent).length, "High-priority commitments", "now"],
    [s.gaps.length, "Uncovered commitments", "sim:7"],
    [s.gaps.filter((t) => t.urgent).length, "Urgent gaps", "now"],
    [
      unique(
        s.list.filter((t) => !t.reason && !t.alternate),
        (t) => t.i,
      ),
      "Routines with only one helper",
      "insights",
    ],
    [
      unique(
        s.gaps.filter((t) => t.reason === "Overlap"),
        (t) => t.who,
      ),
      "Double-booked helpers",
      "trip",
    ],
    [
      bills.length
        ? money(bills.reduce((a, t) => a + (t.amount || 0), 0))
        : "—",
      "Known bills · next 30 days",
      "finance",
    ],
    [
      drill
        ? Math.round((Date.parse(day) - Date.parse(drill.day)) / 86400000) +
          " days"
        : "None",
      "Since last rehearsal",
      "practice",
    ],
    [
      nodes.reduce((a, n) => a + n.missing.length, 0),
      "Missing essential notes",
      "circle",
    ],
  ];
  return `<div id="scenarios" class="dashhead">${tag("Your continuity dashboard")}<h2>Your plans at a glance</h2></div>${scenarios(b)}<div class="row compact"><b>Next 7 days including today</b>${b("checkin", late ? "Check-in overdue" : plan.check?.last === day ? "Checked in today" : "Daily check-in", late ? "danger" : "outline")}${b("finance", "Financial commitments", "outline")}${b("brief:week", "Draft handovers", "outline")}</div><details class="calc"><summary>All 12 planning indicators</summary><div class="metrics">${metrics.map(([v, t, k]) => b(k, `<strong>${v}</strong><span>${t}</span>`, "indicator")).join("")}</div></details>`;
}
export function finance(plan, b, tag) {
  const day = localDay(),
    tasks = plan.planner?.tasks || [],
    items = projection(tasks, 30, plan.planner?.trip || "", day).list.filter(
      (x) => x.area === "Finance",
    );
  const total = (rows) => money(rows.reduce((a, x) => a + (x.amount || 0), 0));
  return `<section class="review">${tag("Finance · next 30 days")}<h2>Financial commitments</h2><p>Track bills, rent, insurance and other deadlines. Record who can check arrangements. Leave out account numbers, card details and passwords. Nothing is paid or accessed here.</p><h3>${total(items)} due · ${total(items.filter((x) => x.reason))} without cover</h3><p>${items.length} upcoming payment${items.length === 1 ? "" : "s"} · ${items.filter((t) => t.amount === undefined).length} missing amounts excluded from totals.</p>${b("bill", "Add financial commitment", "primary")} ${b("brief:finance", "Draft finance notes")} 
 ${items.map((x) => `<div class="issue"><div><b>${e(x.title)} · ${x.amount === undefined ? "Amount unknown" : money(x.amount)}</b><br>${x.day} · ${e(x.backup || "No backup")} · ${x.reason || "Confirmed"}</div>${b("task:" + x.i, "Edit", "outline")}</div>`).join("")}
 <h3>Other financial reminders</h3>${tasks.map((t, i) => (t.area === "Finance" && !items.some((x) => x.i === i) ? b("task:" + i, e(t.title) + " · " + t.date + " · " + t.repeat) : "")).join("") || "<p>None outside this period.</p>"}</section>`;
}
export function handover(plan, kind, b, tag) {
  const long = kind === "legacy",
    day = localDay(),
    trip = plan.planner?.trip;
  const from =
    kind === "sim" || kind.startsWith("horizon")
      ? plus(day, 1)
      : kind === "trip" && trip
        ? trip.from
        : day;
  const to = kind.startsWith("horizon")
    ? plus(from, Number(kind.slice(7)) - 1)
    : kind === "sim"
      ? from
      : kind === "trip" && trip
        ? trip.to
        : plus(day, kind === "finance" ? 29 : 6);
  const { nodes, stats } = buildGraph(plan, from, to);
  const tasks = plan.planner?.tasks || [];
  const areas = ["Family", "Pets", "Home", "Work", "Finance", "Community"];
  const names = [
    "Family care",
    "Pet care",
    "Home",
    "Work & career",
    "Financial commitments",
    "Community",
  ];
  const prompts = [
    "What routines help, who can collect children and who checks on relatives?",
    "Who can feed, walk and care for each pet?",
    "Who can check the home and coordinate essential services?",
    "Which projects need decisions, who is the deputy and where are approved career records?",
    "Who can locate the authorised documents and check payment deadlines?",
    "Which groups should hear about changes?",
  ];
  return `<section class="review">${tag(long ? "Prepare in advance · private draft" : "Review before sharing")}<h2>${long ? "If I die" : "Your handover drafts"}</h2>
 <p>${long ? "Choose a trusted coordinator now. Arrange independent verification of death and permission to share outside IfTomorrow. A missed check-in never releases information. Review every ongoing responsibility, even if a temporary helper has agreed." : "For " + from + " to " + to + ". These drafts rebuild from your latest saved tasks and instructions whenever opened. Check every detail and issue new copies after changes."}</p>
 <div class="row">${b("card", "Choose contacts")}${b("circle", "Edit care and career notes")}${long ? b("run:4", "Rehearse current guide") : ""}</div>
 ${areas
   .map((area, j) => {
     if (kind === "finance" && area !== "Finance") return "";
     const lines = tasks.flatMap((t, i) => {
       const events = stats.list.filter((x) => x.i === i);
       if (
         area !== t.area ||
         (!long && !events.length) ||
         (long && t.repeat === "Once" && t.done)
       )
         return [];
       const n = nodes.find((n) => n.links.includes(i)),
         note = n?.notes[t.topic];
       const body = [
         t.title + (t.person ? " for " + t.person : ""),
         long
           ? t.repeat + " from " + t.date + " at " + t.time
           : events.map((x) => x.day + " " + x.time).join(", "),
         t.amount !== undefined ? money(t.amount) + " per payment" : "",
         t.backup
           ? "Contact " + t.backup + " (" + t.state + ")."
           : "No backup agreed.",
         long
           ? "Confirm a long-term arrangement."
           : events.some((x) => x.reason)
             ? "Cover needs review."
             : "Cover recorded.",
         t.instruction ? t.instruction + " (reviewed " + t.reviewed + ")" : "",
         long && n?.notes.next && t.topic !== "next"
           ? "Long-term notes: " + n.notes.next.text
           : "",
         note
           ? note.text + " (updated " + note.date + ")"
           : t.instruction
             ? ""
             : "Add instructions before sharing.",
       ]
         .filter(Boolean)
         .join("\n");
       return [
         `<article><h3>${e(t.title)}</h3><p>${[t.reviewed, note?.date].some((x) => x && x < plus(day, -90)) ? "Review needed · instructions older than 90 days" : !t.instruction && !note ? "Instructions missing" : "Check the details with your helper"}</p><label>Private draft · edit this copy before sharing<textarea rows="6">${e(body)}</textarea></label><div class="row">${b("task:" + i, "Edit task & instructions", "outline")}${n ? b("person:" + n.id, "Update guide", "quiet") + b("handoff:" + n.id, "Select notes to share", "quiet") : ""}${b("clip", "Copy this draft", "quiet")}</div></article>`,
       ];
     });
     return `<details ${lines.length ? "open" : ""}><summary>${names[j]} · ${lines.length} drafts</summary><p>${prompts[j]}</p>${lines.join("") || b(area === "Finance" ? "bill" : "area:" + area, "Add " + names[j].toLowerCase())}</details>`;
   })
   .join(
     "",
   )}<small>Draft edits last until you leave this screen. Edit the source to keep changes. Copies cannot be remotely updated or revoked.</small></section>`;
}
