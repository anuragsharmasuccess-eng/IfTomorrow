import { demo, escapeHTML as e } from "./core.js";
import { analyse, plus } from "./planner.js";
import { matches } from "./offers.js";
import { readiness } from "./resilience.js";

const button = (go, label, style = "outline") =>
  `<button data-go="${go}" class="${style}" type="button">${label}</button>`;
const names = ["Unexpected absence", "Holiday", "After a death"];
const descriptions = [
  [
    "I’m in hospital tomorrow",
    "Spot a double booking, find a trusted helper and check what still needs attention.",
  ],
  [
    "I’m away for a week",
    "Test a travel companion’s absence, a delayed return and bills due while you’re away.",
  ],
  [
    "I want a plan if I die",
    "Decide who needs care, work or financial instructions and what stays private.",
  ],
];
export function chooser(done, has) {
  return `<section class="storytour"><div class="kicker">Guided demo · ${done.size} of 3 explored</div><h2>What would you like to plan for?</h2>
 <p class="lead">Try four short steps with a fictional family. You can change your answers without affecting your own plan.</p>
 <div class="routes">${descriptions.map(([title, copy], i) => button("lesson:" + i + "-0", `<small>${done.has(i) ? "Explored · Replay" : names[i]}</small><strong>${title}</strong><span>${copy}</span>`, "route")).join("")}</div>
 <div class="row">${button("personal", has ? "Open my plan" : "Start my resilience plan", "primary")}${button("demo", "Explore the dashboard", "quiet")}</div></section>`;
}
const stat = (a, b) => `<div><strong>${a}</strong><span>${b}</span></div>`;
const facts = (...pairs) =>
  `<div class="facts">${pairs.map((pair) => stat(...pair)).join("")}</div>`;
const item = (time, title, desc) =>
  `<div class="moment"><b>${time}</b><div><strong>${title}</strong><span>${desc}</span></div></div>`;
const tip = (title, body) =>
  `<aside class="lessonTip"><b>${title}</b><p>${body}</p></aside>`;
const quote = (text) => `<blockquote>${e(text)}</blockquote>`;
const critical = (s) => s.gaps.filter((t) => t.urgent).length;
export function lessonPlan(i, choice) {
  const p = demo();
  if (i === 0 && choice) {
    p.planner.tasks[1].backup = "Ellis";
    delete p.planner.tasks[1].alternate;
  }
  if (i === 1) {
    p.planner.trip.away = choice ? "Jo" : "";
    p.planner.trip.delay = 2;
  }
  return p;
}
function emergency(choice) {
  const p = demo(),
    q = lessonPlan(0, choice),
    { tasks, trip } = p.planner;
  const run = (a, n) =>
    analyse(a.planner.tasks, trip.from, plus(trip.from, n - 1));
  const first = run(p, 1),
    before = run(p, 7),
    after = run(q, 7),
    today = run(q, 1);
  const candidate = matches(p, 1, 7)[0];
  return [
    [
      "You’re in hospital. What can’t wait?",
      "Imagine you can’t manage tomorrow’s routine. The plan checks each commitment against the people who agreed to help.",
      facts(
        [first.list.length, "commitments tomorrow"],
        [first.gaps.length, "without cover"],
        [critical(first), "critical gaps"],
      ) +
        item(
          "08:00",
          "Maya needs breakfast",
          "Jo agreed to help for 30 minutes.",
        ) +
        item("08:15", "Milo needs a walk", "Jo agreed to this too.") +
        item(
          "14:00",
          "Home insurance · £68",
          "Alex has been asked. There’s no reply yet.",
        ),
      tip(
        "Start with the first urgent gap",
        "Cover now helps a trusted coordinator prioritise tasks. Arrange access in advance. The app cannot detect a hospital stay or call for help.",
      ),
      "Check Jo’s schedule",
    ],
    [
      "One promise overlaps another",
      "Jo can’t be in two places between 08:15 and 08:30. Both commitments remain uncovered until someone agrees to a workable change.",
      '<div class="clash"><div><b>08:00–08:30 · Maya</b>Breakfast with Jo</div><div><b>08:15–08:45 · Milo</b>Walk with Jo</div></div>' +
        quote(p.notes.food.text),
      tip(
        "Why care notes matter",
        "A clock tells a replacement carer when to arrive. Maya’s own words tell them how to make breakfast easier.",
      ),
      "Find a trusted helper",
    ],
    [
      "Could Ellis take Milo?",
      "The community directory checks offers you trust against the recorded schedule. A match is a reason to ask. Only an agreement counts as cover.",
      item(
        "Pets",
        e(candidate.o.name) + " · 07:00–10:00",
        candidate.count + " of " + candidate.total + " walks fit this week.",
      ) +
        quote(
          "Hi Ellis, could you walk Milo at 08:15 for 30 minutes each morning? Please confirm which dates work for you.",
        ),
      tip(
        "Try both outcomes",
        "Leave the request pending or simulate a confirmed agreement. Nothing is sent.",
      ),
      "See the result",
      ["Still waiting", "Ellis agrees"],
    ],
    [
      choice
        ? "One change covers " +
          (before.gaps.length - after.gaps.length) +
          " more commitments"
        : "A request is still pending",
      choice
        ? "Ellis walks Milo and Jo can focus on Maya. The new arrangement resolves both clashes on each of seven mornings."
        : "Jo is still double-booked. The request alone leaves both commitments at risk. Go back to try an agreement.",
      facts(
        [before.gaps.length + " to " + after.gaps.length, "gaps over 7 days"],
        [
          critical(before) + " to " + critical(after),
          "critical gaps over 7 days",
        ],
        [today.gaps.length, "gaps tomorrow"],
      ) +
        item(
          "Next",
          "Confirm the £68 insurance reminder",
          "Ask Alex to confirm and review any other gaps in the dashboard.",
        ),
      tip(
        "What to do in your own plan",
        "Add one crucial routine, include the small details a new helper needs and agree a second contact.",
      ),
      "Open the dashboard",
    ],
  ];
}
function holiday(choice) {
  const p = lessonPlan(1, choice),
    { tasks, trip } = p.planner;
  const week = analyse(tasks, trip.from, trip.to, ""),
    away = analyse(tasks, trip.from, trip.to, trip.away);
  const extended = analyse(tasks, trip.from, plus(trip.to, 2), trip.away);
  const extra = extended.gaps.filter((x) => x.day > trip.to);
  const date = (d) =>
    new Date(d + "T12:00Z").toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    });
  return [
    [
      "What needs covering while you’re away?",
      "Your holiday starts tomorrow. The planner expands daily, weekly and monthly routines into individual commitments for the dates you choose.",
      facts(
        ["7 days", date(trip.from) + " – " + date(trip.to)],
        [week.covered, "covered"],
        [week.gaps.length, "uncovered"],
      ) +
        item(
          "Home",
          "Seedlings and spare keys",
          "Check household visits and the return date.",
        ) +
        item(
          "Work",
          "Operations call",
          "Alex has been asked to cover the call.",
        ) +
        item(
          "Money",
          "£68 home insurance",
          "Agree who checks the payment arrangement.",
        ),
      tip(
        "Before you leave",
        "Use your home time zone. Include the people travelling with you so the plan can check their promises too.",
      ),
      "Test a travel companion",
    ],
    [
      "What if Jo comes with you?",
      "Try taking Jo out of the support network. Each evening check-in with Nan would lose its agreed helper. Existing clashes are already counted.",
      facts(
        [away.gaps.length, "gaps this week"],
        [away.gaps.length - week.gaps.length, "extra gaps"],
        [
          away.gaps.filter((x) => x.person === "Nan").length,
          "missed cover for Nan",
        ],
      ) +
        item(
          "19:00",
          "Nan’s daily call",
          choice
            ? "Jo is away. Agree another caller before travelling."
            : "Jo stays home and can make these calls.",
        ),
      tip(
        "See the difference",
        "Change the travel party below. The totals update using the same scheduling rules as your dashboard.",
      ),
      "Test a delayed return",
      ["Jo stays home", "Jo travels too"],
    ],
    [
      "Your return is delayed by two days",
      "The plan checks what falls due between your original and revised return. The key handover now falls inside the absence.",
      facts(
        [date(trip.to), "planned last day"],
        [date(plus(trip.to, 2)), "revised last day"],
        [extra.length, "extra gaps"],
      ) +
        item(
          "16:00",
          "Return the spare keys",
          "A one-off task on day eight needs a helper.",
        ) +
        item(
          "Daily",
          "Review repeated tasks",
          "Reconfirm the extra dates with carers and colleagues.",
        ),
      tip(
        "Avoid an accidental extension",
        "The delay is a stress test. Save revised dates before preparing a longer handover.",
      ),
      "Review the handover",
    ],
    [
      "Leave a plan each helper can use",
      "The seven-day plan has " +
        away.gaps.length +
        " gaps with Jo " +
        (choice ? "away" : "at home") +
        ". Review the remaining tasks before relying on it.",
      item("Pets", "For the dog walker", e(p.circle[0].notes.first.text)) +
        item("Work", "For the deputy", e(tasks[2].instruction)) +
        item(
          "Finance",
          "For the approved contact",
          e(tasks.at(-1).instruction),
        ),
      tip(
        "Before departure",
        "Confirm outstanding requests, share separate instructions and agree what to do if the return date changes. The holiday planner below keeps your choice of travel companion.",
      ),
      "Open the holiday planner",
    ],
  ];
}
function legacy(choice) {
  const p = demo(),
    tasks = p.planner.tasks;
  const samples = [
    [
      "Care coordinator",
      p.notes.voice.text,
      "Maya’s preferences only. Excludes bills and workplace details.",
    ],
    [
      "Work deputy",
      tasks[2].instruction,
      "The approved team location and next decision only. Excludes family notes.",
    ],
    [
      "Financial contact",
      tasks.at(-1).instruction,
      "A reminder about authorised documents. Excludes passwords and account details.",
    ],
  ];
  const [title, text, limit] = samples[choice];
  return [
    [
      "If I die, where would someone start?",
      "Prepare this while you can discuss it together. A person who helps for one day may be unable to take on a permanent responsibility.",
      item(
        "First",
        "Care for Maya and Milo",
        "Agree who can take over routines immediately.",
      ) +
        item(
          "Next",
          "Home, work and community",
          "Identify a keyholder, work deputy and volunteer contact.",
        ) +
        item(
          "Ongoing",
          "Recurring commitments",
          "List bills and the location of authorised records.",
        ),
      tip(
        "Agree a process in advance",
        "Choose a coordinator, an alternative and a separate way to verify circumstances and permission. Inactivity never triggers a release.",
      ),
      "Find missing knowledge",
    ],
    [
      "What would only you know?",
      "The dashboard checks whether each profile has essential instructions. A rehearsal helps you discover details that a list can miss.",
      facts(
        [readiness(p).rows[3][2], "essential notes present"],
        [readiness(p).rows[3][3] - readiness(p).rows[3][2], "missing notes"],
      ) +
        quote(p.circle[1].notes.voice.text) +
        item(
          "Missing",
          "Mum’s first visit",
          "Ask Mum what the next person should do when they arrive. Save her answer in her guide.",
        ),
      tip(
        "Preserve work knowledge too",
        "Document open decisions, where approved career records live and who is authorised to use them. Keep confidential material out of the plan.",
      ),
      "Choose a recipient",
    ],
    [
      "Who should receive which details?",
      "Choose a recipient to preview how a handover changes. Each example uses a different part of the plan.",
      "<h3>" +
        title +
        "</h3>" +
        quote(text) +
        tip("Scope of this preview", limit),
      tip(
        "You control every copy",
        "Select just the approved notes in a profile. Check the preview before exporting and share the passphrase separately.",
      ),
      "Plan a rehearsal",
      ["Care coordinator", "Work deputy", "Financial contact"],
    ],
    [
      "Can they take over without your help?",
      "You reviewed the " +
        title.toLowerCase() +
        " example. In real life, agree access before it is needed and test the handover together.",
      item(
        "Prepare",
        "Make separate copies",
        "Use the Legacy drafts to identify gaps. Select approved profile notes for each person.",
      ) +
        item(
          "Rehearse",
          "Ask them to explain the next step",
          "Check they can open their own copy without access to your full plan.",
        ) +
        item(
          "Review",
          "Replace outdated copies",
          "After a change, update the source and reissue copies. Your dashboard flags ageing information.",
        ),
      tip(
        "Important limits",
        "IfTomorrow cannot verify a death, establish authority, unlock a private plan for relatives or deliver files automatically. Arrange independent verification and secure access outside the app.",
      ),
      "Open legacy drafts",
    ],
  ];
}
export function lesson(i, step, choice, done, has) {
  const [title, intro, body, tipText, next, options] = [
    emergency,
    holiday,
    legacy,
  ][i](choice)[step];
  const go = (n) => "lesson:" + i + "-" + n;
  const remaining = [0, 1, 2].find((n) => n !== i && !done.has(n));
  return `<section class="storytour"><div class="maptop">${button("walk:0", "All scenarios", "outline")}<b>${names[i]} · ${step + 1} of 4</b></div>
 <div class="rail">${["Situation", "Risk", "Action", "Outcome"].map((v, n) => button(go(n), v, step === n ? "here" : "quiet")).join("")}</div>
 <h2>${title}</h2><p class="lead">${intro}</p>
 ${options ? `<div class="options">${options.map((v, j) => `<button type="button" aria-pressed="${j === choice}" data-go="option:${i}-${step}-${j}">${v}</button>`).join("")}</div>` : ""}
 <div class="lessonbody" aria-live="polite">${body}</div>${tipText}
 <div class="walknav">${button(step ? go(step - 1) : "walk:0", "Back", "quiet")}${button(step === 3 ? "explore:" + i : go(step + 1), next, "primary")}</div>
 ${step === 3 ? `<div class="row">${remaining !== undefined ? button("lesson:" + remaining + "-0", "Next scenario · " + names[remaining]) : button("walk:0", "Review all scenarios")}${button("personal", has ? "Open my own plan" : "Start my resilience plan", "quiet")}</div>` : ""}</section>`;
}
