import {
  alerts,
  alertPage,
  sendOptions,
  compose,
  futureGaps,
} from "./support.js";
import { chooser, lesson, lessonPlan } from "./tour.js";
import { overview, community, offerForm } from "./network.js";
import { offer, matches } from "./offers.js";
import {
  landing,
  examples,
  report,
  route,
  example,
  finance,
  handover,
} from "./resilience.js";
import {
  buildGraph,
  people,
  train,
  adapt,
  ontology,
  types,
  typeFor,
} from "./ontology.js";
import { normal, localDay, plus } from "./planner.js";
import { circleUI } from "./circle.js";
import { dashboard } from "./dashboard.js";
import {
  topics as catalogue,
  cases as scenarios,
  today,
  blank,
  demo,
  escapeHTML as e,
  search,
  subset,
  keys,
  seal,
  openPlan,
} from "./core.js";

const $ = (s) => document.querySelector(s);
const root = $("main"),
  modal = $("dialog"),
  storage = "iftomorrow:1";
const btn = (action, text, style = "secondary") =>
  `<button type="button" class="${style}" data-go="${action}">${text}</button>`;
const tag = (t) => `<div class="tag">${t}</div>`;
const date = (s) =>
  new Date(s + "T12:00:00Z").toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
let focusName = "";
function current() {
  if (mode === "file") return { ...plan, type: plan.type || "Person" };
  const list = people(plan);
  return list.find((p) => normal(p.name) === focusName) || list[0];
}
function subject() {
  return { ...current(), author: plan.author };
}
function sections() {
  return adapt(catalogue, current().type);
}
const topic = (k) => sections().find((t) => t[0] === k);
const section = (k) => current().notes[k];
function exercises() {
  const type = current().type;
  if (type === "Person") return scenarios;
  const titles =
    type === "Pet"
      ? [
          "First visit",
          "A full day",
          "If routines change",
          "Overnight stay",
          "Longer care",
        ]
      : [
          "First day",
          "Routine cover",
          "Loss of access",
          "Unexpected absence",
          "Longer handover",
        ];
  return titles.map((t, i) => [
    t,
    "Walk through this situation with the person taking over.",
    [
      ["first", "contacts"],
      ["day", "food", "evening", "contacts"],
      ["comfort", "safety", "boundaries", "contacts"],
      ["evening", "day", "first", "contacts"],
      ["next", "contacts", "boundaries", "safety"],
    ][i].filter((k) => ontology[type].includes(k)),
  ]);
}
function selectProfile(id) {
  focusName = normal(people(plan)[id]?.name || plan.name);
}
function contextBar() {
  return canWrite()
    ? `<div class="scope">${btn("circle", "Care circle", "quiet")} <strong>${e(current().name)}</strong><div>${btn("guide", "Guide", "mini")}${btn("practice", "Rehearse", "mini")}${btn("share", "Hand over", "mini")}</div></div>`
    : "";
}

let plan,
  session,
  mode = "",
  snapshot,
  screen = "",
  dirty = false,
  timer,
  epoch = 0,
  busy = false;
let rehearsal,
  selectedRoutines = [],
  selected = [],
  handoverMode;
let deadline = 0;
const canWrite = () => ["own", "demo"].includes(mode);
function saved() {
  try {
    return localStorage.getItem(storage);
  } catch {
    return null;
  }
}
function arm() {
  clearTimeout(timer);
  deadline = Date.now() + 300000;
  if (plan || modal.open) timer = setTimeout(reset, 5 * 60 * 1000);
}
// Clearing the view also invalidates in-flight decryption and writes.
const completed = new Set();
const choices = [1, 1, 0];
function reset() {
  completed.clear();
  choices.splice(0, 3, 1, 1, 0);
  focusName = "";
  board.stop();
  epoch++;
  plan = session = snapshot = rehearsal = null;
  mode = "";
  dirty = false;
  selected = [];
  selectedRoutines = [];
  busy = false;
  close();
  home();
}
function close() {
  modal.close();
  $("#inside").replaceChildren();
  arm();
}
function popup(title, html) {
  $("#inside").innerHTML =
    `<h2 id="title">${title}</h2>${html}<p role="alert"></p>`;
  if (!modal.open) modal.showModal();
  modal.scrollTop = 0;
  arm();
}
function warn(text) {
  if (modal.open) $("dialog [role=alert]").textContent = text;
  else $("#notice").textContent = text;
}
const password = (confirm = false) =>
  `<label>Passphrase<input type="password" name="password" minlength="12" maxlength="160" required autocomplete="${confirm ? "new" : "current"}-password" placeholder="12 characters or more"></label>${confirm ? '<label>Repeat passphrase<input type="password" name="check" required autocomplete="new-password"></label>' : ""}`;
const submit = (label) =>
  `<button class="primary" type="submit">${label}</button>`;
function page(content, active = "") {
  screen = active;
  if (active === "today") {
    viewDays = 0;
    viewFilter = "All";
  }
  dirty = false;
  $("#notice").textContent = "";
  $("nav").innerHTML = plan
    ? `${mode === "demo" && active !== "walk" ? btn("walk:0", "All scenarios", "quiet") : ""}${canWrite() && active !== "walk" ? btn("alerts", "Alerts · " + alerts(plan).count, "alertBtn") : ""}<span class="badge">${mode === "demo" ? "Fictional demo" : mode === "file" ? "Read only" : "Private guide"}</span>${btn("lock", mode === "demo" ? "Exit demo" : mode === "file" ? "Close file" : "Lock", "outline")}`
    : btn("how", "Examples", "quiet") +
      `<details class="moreTools"><summary>Plan files</summary><div>${btn("file", "Open a file", "quiet")}${btn("restore", saved() ? "Manage saved plan" : "Restore backup", "quiet")}</div></details>`;
  const tabs = canWrite()
    ? [
        ["today", "Dashboard"],
        ["sim:1", "Simulate"],
        ["circle", "Care circle"],
        ["community", "Community"],
        ["trip", "Holiday"],
        ["legacy", "Legacy"],
        ["finance", "Finance"],
        ["insights", "Insights"],
        ["ask", "Ask AI"],
      ]
    : [
        ["guide", "Guide"],
        ["ask", "Search"],
        ["practice", "Rehearse"],
      ];
  const context = ["guide", "practice", "share"].includes(active);
  const tab = ([k, t]) =>
    btn(
      k,
      t,
      (context && canWrite() ? "circle" : active) === k.split(":")[0]
        ? "here"
        : "quiet",
    );
  const navigation = canWrite()
    ? `${tabs.slice(0, 3).map(tab).join("")}<details class="moreTools"><summary>More</summary><div>${tabs.slice(3).map(tab).join("")}</div></details>${btn("now", "Cover now", "sos")}`
    : tabs.map(tab).join("");
  root.innerHTML =
    (plan && !["walk", "welcome"].includes(active)
      ? `<div class="tabs compactNav">${navigation}</div>`
      : "") +
    (context ? contextBar() : "") +
    content;
  root.focus({ preventScroll: true });
  window.scrollTo(0, 0);
  arm();
}
let viewDays = 0,
  viewFilter = "All",
  matchId = -1;
function directory(i = matchId) {
  matchId = i;
  page(community(plan, i, viewDays), "community");
  const menu = $("#gapList");
  if (menu) menu.onchange = () => directory(+menu.value);
}
function home() {
  viewDays = 0;
  viewFilter = "All";
  matchId = -1;
  const has = saved();
  page(landing(has, btn, tag));
}
let horizon = 1,
  briefKind = "week";
function simulate(days) {
  horizon = days;
  page(report(plan, days, btn, tag), "sim");
}
function checkin() {
  const c = plan.check;
  popup(
    "Daily check-in",
    `<p>Choose a daily reminder time. IfTomorrow checks the time only when you open the dashboard. Arrange a separate welfare check with someone you trust. No one is alerted.</p><form id="dailyCheck"><label>Local time<input type="time" required name="time" value="${c?.time || "09:00"}"></label><label class="check"><input type="checkbox" name="here">Record my check-in for today</label>${submit("Save check-in")}</form>${c ? btn("stopcheck", "Turn off check-ins") : ""}`,
  );
}
function persist(next, after) {
  if (mode === "demo") {
    plan = next;
    close();
    return after();
  }
  const stamp = epoch;
  busy = true;
  writePlan(next)
    .then((ok) => {
      if (ok && stamp === epoch) {
        close();
        after();
      }
    })
    .catch(() => {
      if (stamp === epoch) warn("Could not save. Reopen your plan.");
    })
    .finally(() => {
      if (stamp === epoch) busy = false;
    });
}
function privacy() {
  popup(
    "How IfTomorrow works",
    `<div class="trustline">Local storage · Passphrase protection · Manual sharing</div><p>Lock the app before handing someone your device. A plan is readable while unlocked. Your browser, device, extensions and hosting provider are part of the trust boundary. This version has no online account or remote sign-in.</p><h3>Start with permission</h3><p>Write together where possible. Respect a refusal. Agree who can see each section. Never enter passwords, door codes or complete medical records.</p>
 <h3>Where your information goes</h3><p>The app keeps one encrypted circle of profiles and routines in this browser. The same passphrase opens every profile. Use Insights to opt into local learning, pause it or remove examples. Task names and notes can be matched locally using MiniLM. It sends no care content to an AI service. AI rankings may be wrong. The planner checks recorded times, not travel or live availability. Only mark agreed cover as confirmed. It cannot give clinical advice.</p>
 <h3>Keep a way back in</h3><p>There is no passphrase reset. Make an encrypted backup and try opening it. Clearing browser data can remove your guide. Lock before leaving this device. Inactivity clears drafts after five minutes. Switching away locks private guides, including handovers. Save your answer before switching.</p>
 <h3>Share with care</h3><p>Recipients can keep copies. Printouts and PDFs are unencrypted. Review access and replace old copies after changes. This tool does not grant decision-making authority, alert other people automatically or provide an emergency response.</p>
 <p>In immediate danger contact local emergency services. For care instructions use the current professional plan.</p>`,
  );
}
function create() {
  popup(
    "Who relies on you?",
    `<form id="new" data-stage="0"><div class="stageInfo"></div><progress max="3" value="1"></progress>
 <fieldset><p>Choose one person to start. You can add pets, home, work and bills later.</p>
 <label>Their name or alias<input required name="name" maxlength="40" placeholder="Mum"></label>
 <label>Your name or alias<input required name="author" maxlength="60" placeholder="Alex"></label></fieldset>
 <fieldset hidden disabled><p id="promptRoutine"></p>
 <label>What do you do for them?<input name="routine" maxlength="110" placeholder="Take Mum shopping"></label>
 <div class="pair"><label>First date<input name="firstDate" type="date" required min="${localDay()}" max="2099-12-31" value="${plus(localDay(), 1)}"></label>
 <label>Time<input type="time" required name="firstTime" value="09:00"></label></div>
 <label>How often?<select name="repeat"><option>Once</option><option>Daily</option><option>Weekdays</option><option>Weekly</option><option>Monthly</option></select></label>
 <small>Allow 30 minutes for now. You can change this later. Leave the routine blank to skip.</small></fieldset>
 <fieldset hidden disabled><p id="reviewStart"></p><p>Your plan is encrypted in this browser. There’s no passphrase reset. Keep your passphrase somewhere safe.</p>${password(true)}
 <label class="check"><input required type="checkbox">I have permission to record these details.</label></fieldset>
 <div class="row">${btn("previous", "Back", "quiet")}${submit("Continue")}</div></form>`,
  );
  setupStep(0);
}
function setupStep(n) {
  const form = $("#new");
  form.dataset.stage = n;
  const title = [
    "Who relies on you?",
    "Choose one routine",
    "Protect your plan",
  ][n];
  $("#title").textContent = title;
  form.querySelector(".stageInfo").textContent = "Step " + (n + 1) + " of 3";
  form.querySelector("progress").value = n + 1;
  const x = form.elements;
  const name = x.namedItem("name").value.trim();
  $("#promptRoutine").textContent =
    "Think of one thing " + name + " would miss if you were away tomorrow.";
  $("#reviewStart").textContent =
    "Your first plan for " +
    name +
    (x.routine.value.trim()
      ? " · " +
        x.routine.value.trim() +
        " · " +
        x.firstDate.value +
        " at " +
        x.firstTime.value
      : "");
  form.querySelectorAll("fieldset").forEach((f, i) => {
    f.hidden = i !== n;
    f.disabled = i > n;
  });
  form.querySelector('[data-go="previous"]').hidden = n === 0;
  form.querySelector('[type="submit"]').textContent =
    n === 2 ? "Save my plan" : "Continue";
  modal.scrollTop = 0;
  form.querySelector("fieldset:not([hidden]) input").focus();
}
function welcome() {
  const t = plan.planner?.tasks[0];
  page(
    `<section class="firstWin">${tag("Saved on this device")}<h2>Your plan for ${e(plan.name)}</h2>
 ${t ? `<article><h3>${e(t.title)}</h3><p>${e(t.date)} · ${t.time} · ${t.repeat}</p><b>No backup yet</b></article><p>Who could step in? Invite someone you trust and confirm the details together.</p>${btn("community", "Find a backup", "primary")}` : `<p>Start with what a new helper should know about ${e(plan.name)}.</p>${btn("edit:voice", "Add a care note", "primary")}`}
 <div class="row">${btn("guide", "View care guide", "quiet")}${btn("today", "Open dashboard", "quiet")}</div></section>`,
    "welcome",
  );
}
function unlock(kind) {
  const file = kind !== "unlock";
  const erase = kind === "restore" && saved();
  popup(
    file
      ? kind === "restore"
        ? "Restore or erase"
        : "Open an encrypted file"
      : "Unlock your guide",
    `<p>${file ? (kind === "restore" ? "Restore a full backup to this browser. Handover files can only be opened for reading." : "Read a handover or backup without replacing your saved guide. Ask the sender for the passphrase separately.") : "Enter the passphrase used on this device."}</p>
 <form id="${kind}">${file ? '<label>IfTomorrow file<input type="file" name="file" required accept=".ift,.json,application/json"></label>' : ""}${password()}
 ${erase ? '<label class="check"><input type="checkbox" required>Replace my current guide. I have backed it up.</label>' : ""}
 ${submit(kind === "restore" ? "Restore full backup" : "Unlock")}</form>
 ${erase ? btn("erase", "Erase this browser’s entire circle", "danger") : ""}`,
  );
}
function guide() {
  const n = Object.keys(current().notes).length;
  page(
    `<section class="heading"><div>${tag("Care guide · " + e(plan.author))}<h2>${e(current().name)}’s guide</h2><p>${mode === "file" ? "Read-only view of this guide. Check these with the person and the current carer." : mode === "demo" ? "Use fictional details. Changes disappear when you exit." : "Write down what the next person should know. Leave unknowns blank."}</p></div>
 <div class="counter"><b>${n} / ${sections().length}</b> sections included<progress max="${sections().length}" value="${n}"></progress></div></section>
 <div class="row">${canWrite() ? btn("share", "Choose handover notes", "primary") : ""}${canWrite() && n < sections().length ? btn("edit:" + sections().find(([k]) => !section(k))[0], n ? "Next unanswered question" : "Add the first note", "primary") : btn("ask", "Ask the guide", "primary")}${btn("practice", "Practise a handover")}${mode === "own" ? btn("backup", "Back up entire circle", "quiet") : ""}</div>
 ${canWrite() ? circle.schedule(current()) : includedRoutines(plan.routines)}<section class="grid">${sections()
   .filter(([k]) => canWrite() || section(k))
   .map(
     ([k, t, q]) =>
       `<button class="tile" data-go="edit:${k}"><div>${tag(t)}<h3>${q}</h3></div><span>${section(k) ? "Updated " + date(section(k).date) : "Add an answer"}</span></button>`,
   )
   .join(
     "",
   )}</section>${mode === "own" ? btn("erase", "Erase entire local circle", "danger") : ""}`,
    "guide",
  );
}
function quote(k, edit = true) {
  const n = section(k);
  return `<article>${tag(topic(k)[1])}${n ? `<p class="quote">${e(n.text)}</p><small>${e(plan.author)} · ${date(n.date)}</small>` : "<p>No answer supplied. Ask the person or the agreed contact before acting.</p>"}
 ${edit && canWrite() ? btn("edit:" + k, n ? "Review answer" : "Add this answer", "quiet") : ""}</article>`;
}
function edit(k) {
  const [, t, q, hint] = topic(k);
  page(
    `<div class="narrow">${btn("guide", "‹ All sections", "quiet")}${tag(t)}<h2>${q}</h2>
 ${
   canWrite()
     ? `<p>${hint}</p><form id="edit" data-key="${k}"><label>${current().type === "Person" ? "In their own words, where possible" : "Agreed instructions"}<textarea name="answer" required maxlength="1600" rows="7" placeholder="A small detail that makes a difference…">${e(section(k)?.text || "")}</textarea></label><small>Include what was agreed. Leave out guesses, access codes and medical directions.</small>
 <div class="row">${submit(mode === "demo" ? "Update demo" : "Save answer")}${section(k) ? btn("remove:" + k, "Remove answer", "danger") : ""}</div></form>`
     : quote(k, false)
 }</div>`,
    "guide",
  );
}
function ask(query = "") {
  const hits = search(query).filter((k) => topic(k));
  page(
    `<div class="narrow">${tag("Find tasks & care notes")}<h2>Ask about ${e(current().name)}</h2><p>${canWrite() ? "Search this profile’s tasks and notes by meaning. AI suggests related records, which may be incomplete." : "Search the supplied topics by keyword."}</p>
 ${canWrite() ? circle.picker() : ""}<form id="query" class="row"><input aria-label="Question" required name="query" maxlength="180" placeholder="What helps when it’s noisy?" value="${e(query)}">${submit("Find notes")}</form>
 <div class="row chips">${["Breakfast", "Feeling overwhelmed", "Who can I call?", "Bedtime", "Care plan"].map((t) => btn("query:" + t, t)).join("")}</div>
 <div id="intelligence"></div>
 ${query ? (hits.length ? hits.map((k) => quote(k)).join("") : "<article>No matching topic. Ask the person or trusted carer. Try a word such as “sleep” or “transport”.</article>") : ""}</div>`,
    "ask",
  );
  if (query && canWrite()) board.question(query);
}
function practise() {
  page(
    `<div class="heading"><div>${tag("Practise together")}<h2>What would you do?</h2><p>Let the next carer try first. Compare their answer with the guide and mark anything that needs a conversation.</p></div></div>
 <section class="grid">${exercises()
   .map(
     ([name, desc, ids], i) =>
       `<button class="tile" data-go="run:${i}"><div>${tag(ids.filter(section).length + " of " + ids.length + " notes available")}<h3>${name}</h3><p>${desc}</p></div><span>Begin rehearsal</span></button>`,
   )
   .join("")}</section>`,
    "practice",
  );
}
function step(reveal = false) {
  const { index, pos, gaps } = rehearsal;
  const [name, desc, ids] = exercises()[index];
  const k = ids[pos];
  page(
    `<div class="narrow">${tag(name)}${
      !k
        ? `<h2>${gaps.length ? "Talk through these gaps" : "Rehearsal complete"}</h2>
 <p>${gaps.length ? "Review each item together before the handover. Copy the list first if you want to keep it." : "You marked these answers as clear. Confirm availability and review current instructions together."} This exercise cannot certify readiness.</p>
 ${gaps.map((id) => quote(id)).join("")}${btn("practice", "Choose another situation")}`
        : `<p>${desc}</p><progress max="${ids.length}" value="${pos + 1}"></progress><h2>${topic(k)[2]}</h2>
 ${
   reveal
     ? quote(k, false) +
       `<div class="row">${section(k) ? btn("clear", "We agree", "primary") : ""}${btn("gap", "Needs follow-up")}</div>`
     : "<p>Say what you would do before revealing the answer.</p>" +
       btn("reveal", "Check the guide", "primary")
 }`
    }</div>`,
    "practice",
  );
}
function routineLabels() {
  return (plan.planner?.tasks || [])
    .filter((t) => normal(t.person) === normal(current().name))
    .map(
      (t) =>
        t.title +
        " · " +
        t.time +
        " · " +
        t.minutes +
        " min · " +
        t.repeat +
        " from " +
        t.date,
    );
}
function includedRoutines(rows) {
  return rows?.length
    ? `<article>${tag("Selected routines")}<ul>${rows.map((r) => "<li>" + e(r) + "</li>").join("")}</ul></article>`
    : "";
}
function share(preset = -1) {
  selected = preset === -1 ? [] : exercises()[preset][2];
  page(
    `<div class="narrow">${tag("Share only what is needed")}<h2>Hand over ${e(current().name)}’s guide</h2><p>Only tick notes and routines approved for this recipient. Check titles for private details. Contact lists and trip dates are excluded unless written into a selected item. The guide name, writer and note dates will also appear. Lock before leaving your screen. You’ll review everything before making a copy.</p>
 <details><summary>Start from a situation</summary><p>These suggestions change the ticked boxes. Check each one before making a copy.</p><div class="row chips">${exercises()
   .map(([title], i) => btn("preset:" + i, title))
   .join("")}</div></details>
 <form id="select">${
   routineLabels().length
     ? "<h3>Routines</h3>" +
       routineLabels()
         .map(
           (r, i) =>
             `<label class="check option"><input type="checkbox" name="routine" value="${i}">${e(r)}</label>`,
         )
         .join("")
     : ""
 }<h3>Guide notes</h3>${
   sections()
     .filter(([k]) => section(k))
     .map(
       ([k, t]) =>
         `<label class="check option"><input type="checkbox" name="item" value="${k}" ${selected.includes(k) ? "checked" : ""}>${t}</label>`,
     )
     .join("") || "<p>Add an answer in Guide first.</p>"
 }
 ${Object.keys(current().notes).length || routineLabels().length ? submit("Review handover") : ""}</form></div>`,
    "share",
  );
}
function preview() {
  page(
    `<div class="narrow printable">${tag(mode === "demo" ? "Fictional example · practice only" : "Personal handover · private")}<h2>Care for ${e(current().name)}</h2><p>Prepared by ${e(plan.author)} · ${date(today())}</p>
 <small>Check current instructions with the person and the usual carer. Only the selected sections are included.</small>${includedRoutines(selectedRoutines)}${selected.map((k) => quote(k, false)).join("")}
 <div class="noPrint"><p>Printed copies and PDFs are unencrypted. Only hand them to the agreed recipient.</p>
 <div class="row">${btn("encrypt", "Create encrypted copy", "primary")}${btn("print", "Print / PDF")}${btn("share", "Change selection", "quiet")}</div></div></div>`,
    "share",
  );
}
function exportFile(backup) {
  handoverMode = !backup;
  popup(
    backup ? "Full backup" : "Encrypted handover",
    `<p>${backup ? "This includes all saved answers, work and personal tasks and the saved trip. Every profile, saved wallet card and approved training example is included. Pick a backup passphrase and keep it somewhere separate." : "Only reviewed notes and routines are included along with the profile and writer names. Use a new passphrase. Send it separately from the file. The recipient can open it with “Open a file”."}</p><form id="send">${password(true)}<label class="check"><input type="checkbox" required>I have checked the contents and permission to make this copy.</label>${submit("Download .ift file")}</form>`,
  );
}
function download(raw) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([raw], { type: "application/octet-stream" }),
  );
  link.download =
    "IfTomorrow-" +
    (handoverMode ? "handover" : "backup") +
    "-" +
    today() +
    ".ift";
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}
// Compare with the last encrypted snapshot before replacing the entire record.
async function save(next, keyset, expected) {
  const id = epoch;
  const raw = await seal(next, keyset);
  if (id !== epoch) return false;
  if (saved() !== expected)
    throw Error("The guide changed elsewhere. Lock and reopen before editing.");
  localStorage.setItem(storage, raw);
  snapshot = raw;
  plan = next;
  session = keyset;
  mode = "own";
  return true;
}
async function change(k, value) {
  const next = structuredClone(plan);
  let record = next;
  const profile = current();
  if (normal(profile.name) !== normal(plan.name)) {
    next.circle ??= [];
    record = next.circle.find((p) => normal(p.name) === normal(profile.name));
    if (!record) {
      if (next.circle.length >= 24)
        return warn("A maximum of 24 additional guides is supported.");
      record = { name: profile.name, type: profile.type, notes: {} };
      next.circle.push(record);
    }
  }
  if (value) record.notes[k] = { text: value, date: today() };
  else delete record.notes[k];
  if (mode === "demo") plan = next;
  else if (mode !== "own" || !(await save(next, session, snapshot))) return;
  guide();
  warn(
    mode === "demo"
      ? "Example updated for this session."
      : "Guide saved on this device.",
  );
}
async function handle(form) {
  const id = epoch;
  const data = new FormData(form);
  const get = (k) => String(data.get(k) || "").trim();
  if (
    form.id === "give" ||
    (canWrite() && ["offer", "importoffer"].includes(form.id))
  ) {
    let candidate;
    try {
      candidate = offer(
        form.id === "importoffer"
          ? JSON.parse(get("code"))
          : Object.fromEntries(data),
      );
    } catch {
      return warn(
        "Use a valid offer, an alias without commas and a start time before the end time.",
      );
    }
    if (form.id === "give")
      return popup(
        "Share privately",
        `<p>Send only to the intended person. They can paste this in Community under Import an offer.</p><textarea readonly rows="5" aria-label="Offer">${e(JSON.stringify(candidate))}</textarea>${sendOptions()}`,
      );
    const list = plan.offers || [];
    if (list.length >= 50) return warn("This community already has 50 offers.");
    if (
      list.some(
        (x) =>
          normal(x.name) === normal(candidate.name) &&
          x.area === candidate.area,
      )
    )
      return warn(
        "You already have an offer from this alias in this area. Review or remove it first.",
      );
    if (
      await writePlan({
        ...plan,
        offers: [...list, { ...candidate, trusted: false }],
      })
    ) {
      close();
      directory();
    }
    return;
  }
  if (form.id === "new" && +form.dataset.stage < 2) {
    if (!get("name") || !get("author"))
      return warn("Enter both names or aliases.");
    warn("");
    return setupStep(+form.dataset.stage + 1);
  }
  const pass = data.get("password");
  if (
    data.has("check") &&
    (pass !== data.get("check") || pass.trim().length < 12)
  )
    return warn(
      "Use matching passphrases with at least 12 non-padding characters.",
    );
  if (
    canWrite() &&
    ["addProfile", "searchCircle", "wallet", "probe"].includes(form.id)
  )
    return circle.submit(form, data);
  if (["capture", "holiday", "task"].includes(form.id) && canWrite())
    return board.submit(form, data);
  if (canWrite() && form.id === "dailyCheck") {
    if (
      await writePlan({
        ...plan,
        check: {
          time: get("time"),
          last: data.has("here") ? localDay() : plan.check?.last || "",
        },
      })
    ) {
      close();
      board.daily();
    }
    return;
  }
  if (canWrite() && form.id === "reply") {
    const next = structuredClone(plan),
      t = next.planner.tasks[form.dataset.i];
    if (get("state") === "Declined") {
      delete t.alternate;
    } else {
      t.backup = t.alternate;
      delete t.alternate;
      t.state = get("state");
    }
    if (await writePlan(next)) {
      close();
      simulate(horizon);
    }
    return;
  }
  switch (form.id) {
    case "query":
      return ask(get("query"));
    case "edit":
      if (!get("answer")) return warn("Write an answer first.");
      return change(form.dataset.key, get("answer"));
    case "select":
      selected = data.getAll("item");
      selectedRoutines = data
        .getAll("routine")
        .map((i) => routineLabels()[Number(i)])
        .filter(Boolean);
      if (!selected.length && !selectedRoutines.length)
        return warn("Select at least one note or routine.");
      return preview();
    case "new": {
      if (!get("name") || !get("author"))
        return warn("Both names are required.");
      const keyset = await keys(pass);
      if (
        id !== epoch ||
        !(await save(
          {
            ...blank(get("name"), get("author")),
            ...(get("routine")
              ? {
                  planner: {
                    trip: null,
                    tasks: [
                      {
                        title: get("routine"),
                        person: get("name"),
                        area: "Family",
                        date: get("firstDate"),
                        time: get("firstTime"),
                        repeat: get("repeat"),
                        minutes: 30,
                        backup: "",
                        state: "Unassigned",
                        urgent: false,
                        done: "",
                      },
                    ],
                  },
                }
              : {}),
          },
          keyset,
          null,
        ))
      )
        return;
      break;
    }
    case "unlock":
    case "file":
    case "restore": {
      const expected = saved();
      const f = data.get("file");
      if (f?.size > 4000000)
        return warn("Choose an IfTomorrow file smaller than 4 MB.");
      const raw = f ? await f.text() : expected;
      let opened;
      try {
        opened = await openPlan(raw, pass);
      } catch {
        return (
          id === epoch &&
          warn("Could not unlock. Check your passphrase and file.")
        );
      }
      if (id !== epoch) return;
      if (form.id === "file") {
        plan = opened.plan;
        mode = "file";
      } else {
        if (opened.plan.kind !== "plan")
          return warn("This is a handover. Use Open a file to read it.");
        if (form.id === "restore") {
          if (expected && !form.querySelector("input[type=checkbox]:checked"))
            return warn("A guide already exists. Reopen Restore.");
          if (!(await save(opened.plan, opened.session, expected))) return;
        } else {
          plan = opened.plan;
          session = opened.session;
          snapshot = raw;
          mode = "own";
        }
      }
      break;
    }
    case "send": {
      const next = handoverMode ? subset(subject(), selected) : plan;
      if (handoverMode && selectedRoutines.length)
        next.routines = selectedRoutines;
      const raw = await seal(next, await keys(pass));
      if (id !== epoch) return;
      download(raw);
      close();
      return warn(
        "Download requested. Check your downloads and test the file before relying on it.",
      );
    }
    case "erase":
      if (get("confirm") !== "ERASE") return warn("Type ERASE to confirm.");
      if (saved() !== snapshot)
        return warn("Data changed. Close and reopen first.");
      localStorage.removeItem(storage);
      return reset();
  }
  close();
  if (form.id === "new") welcome();
  else if (canWrite()) board.daily();
  else guide();
}
document.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (busy) return;
  const stamp = epoch;
  busy = true;
  try {
    await handle(event.target);
  } catch {
    if (stamp === epoch)
      warn(
        "Could not complete this step. Check browser storage, HTTPS and whether a different tab changed the guide.",
      );
  } finally {
    if (stamp === epoch) busy = false;
  }
});
document.addEventListener("click", (event) => {
  if (!event.target.closest(".moreTools"))
    document
      .querySelectorAll(".moreTools[open]")
      .forEach((el) => (el.open = false));
  const b = event.target.closest("[data-go]");
  if (!b) return;
  event.preventDefault();
  const [go, arg] = b.dataset.go.split(":");
  document
    .querySelectorAll(".moreTools[open]")
    .forEach((el) => (el.open = false));
  if (go === "lock") return reset();
  if (go === "replyForm")
    return popup(
      "Offer your support",
      `<p>Only respond if you recognise the sender. No account is required. This form does not reveal anyone’s plan. You can also decline by replying directly.</p>${offerForm(true)}`,
    );
  if (["safeCopy", "nativeShare", "emailDraft"].includes(go) && modal.open) {
    const text = $("dialog textarea")?.value.trim();
    if (!text) return warn("Enter a message first.");
    if (go === "emailDraft") {
      const a = document.createElement("a");
      a.href =
        "mailto:?subject=IfTomorrow%20%7C%20Support&body=" +
        encodeURIComponent(text);
      a.click();
      return;
    }
    const stamp = epoch;
    const share = async () => {
      try {
        if (go === "nativeShare") await navigator.share({ text });
        else await navigator.clipboard.writeText(text);
        if (stamp === epoch && modal.open)
          warn(
            go === "safeCopy"
              ? "Copied. Paste only into a private conversation."
              : "Check your chosen app to confirm sending.",
          );
      } catch (err) {
        if (stamp === epoch && modal.open)
          warn(
            err.name === "AbortError"
              ? "Sharing cancelled."
              : "Select the message and copy it manually.",
          );
      }
    };
    return share();
  }
  if (busy) return;
  if (
    dirty &&
    !["privacy", "close", "remove"].includes(go) &&
    !confirm("Leave without saving this answer?")
  )
    return;
  if (
    ["walk", "lesson", "option", "explore", "personal"].includes(go) &&
    (!plan || mode === "demo")
  ) {
    if (go === "personal") {
      reset();
      return saved() ? unlock("unlock") : create();
    }
    if (!plan) {
      plan = demo();
      mode = "demo";
    }
    if (go === "walk") return page(chooser(completed, saved()), "walk");
    const [i, step, choice] = arg.split("-").map(Number);
    if (go === "explore") {
      plan = lessonPlan(i, choices[i]);
      focusName = "";
      viewDays = 0;
      matchId = -1;
      if (i === 0) return board.daily();
      if (i === 1) return board.action("trip");
      briefKind = "legacy";
      return page(handover(plan, "legacy", btn, tag), "legacy");
    }
    if (go === "option") choices[i] = choice;
    if (step === 3) completed.add(i);
    const markup = lesson(i, step, choices[i], completed, saved());
    if (go === "option") {
      const html = document.createElement("template");
      html.innerHTML = markup;
      $(".lessonbody").innerHTML =
        html.content.querySelector(".lessonbody").innerHTML;
      document
        .querySelectorAll(".options button")
        .forEach((button, j) =>
          button.setAttribute("aria-pressed", String(j === choice)),
        );
      return;
    }
    return page(markup, "walk");
  }
  if (!plan && go === "previous")
    return setupStep(Math.max(0, +$("#new").dataset.stage - 1));
  if (!plan && go === "how")
    return page(examples(saved(), btn, tag), "examples");
  if (!plan && go === "sample") {
    const fixed = arg.endsWith("y"),
      days = parseInt(arg);
    $("#sample").innerHTML = example(days, fixed, btn);
    $("#sample").querySelector(".outline").focus({ preventScroll: true });
    const start = $('[data-go^="tour:"]');
    if (start) {
      start.dataset.go = "tour:" + days + (fixed ? "y" : "");
      start.textContent =
        days === 1 ? "Simulate tomorrow" : "Simulate " + days + " days";
    }
    return;
  }
  if (!plan && ["start", "tour", "path"].includes(go)) {
    plan = demo();
    mode = "demo";
    focusName = "";
    if (go === "tour") {
      if (arg.endsWith("y")) {
        plan.planner.tasks[1].backup = "Ellis";
        delete plan.planner.tasks[1].alternate;
      }
      return simulate(parseInt(arg));
    }
    const target =
      go === "path" ? route(arg) : ["sim:1", "trip", "legacy"][arg];
    const [a, id] = target.split(":");
    if (a === "sim") return simulate(1);
    if (a === "legacy") briefKind = "legacy";
    if (a === "legacy")
      return page(handover(plan, "legacy", btn, tag), "legacy");
    board.daily();
    if (a === "checkin") return checkin();
    if (a === "ask") return ask("Breakfast");
    if (a === "run") {
      rehearsal = { index: 4, pos: 0, gaps: [] };
      return step();
    }
    if (circle.actions.includes(a)) return circle.action(a, id);
    return board.action(a, id);
  }
  if (canWrite()) {
    switch (go) {
      case "view": {
        const [n, a] = arg.split("-");
        viewDays = +n;
        viewFilter = a;
        $("#supportMap").innerHTML = overview(plan, viewDays, viewFilter);
        $("#supportMap")
          .querySelector('[data-go="' + b.dataset.go + '"]')
          .focus({ preventScroll: true });
        return;
      }
      case "inviteSupport":
        return popup("Invite a supporter", compose(window.location.href));
      case "alerts":
        viewDays = 0;
        return page(alertPage(plan), "alerts");
      case "gapCalendar": {
        const raw = futureGaps(plan);
        if (!raw)
          return warn("No gaps starting more than 30 minutes from now.");
        const link = document.createElement("a");
        link.href = URL.createObjectURL(
          new Blob([raw], { type: "text/calendar" }),
        );
        link.download = "IfTomorrow-gaps.ics";
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 30000);
        return warn(
          "Import the file and verify reminders. Gaps starting within 30 minutes are omitted.",
        );
      }
      case "community":
        return directory(-1);
      case "match":
        return directory(+arg);
      case "give":
      case "offer":
        return popup(
          go === "give" ? "Offer my help" : "Add a helper",
          offerForm(go === "give"),
        );
      case "importoffer":
        return popup(
          "Import an offer",
          `<form id="importoffer"><label>Paste an IfTomorrow offer<textarea name="code" maxlength="600" rows="4" required></textarea></label><p>Offers are unverified. Check the sender independently.</p>${submit("Add for review")}</form>`,
        );
      case "trust":
      case "dropoffer": {
        const next = structuredClone(plan),
          o = next.offers[arg];
        if (go === "dropoffer") {
          if (
            !confirm(
              "Remove this offer? Review any existing arrangements separately.",
            )
          )
            return;
          next.offers.splice(+arg, 1);
        } else {
          if (
            !o.trusted &&
            !confirm(
              "Have you independently verified " +
                o.name +
                ", their suitability and permission to be listed for " +
                o.area +
                "?",
            )
          )
            return;
          o.trusted = !o.trusted;
        }
        return persist(next, () => directory());
      }
      case "invite":
      case "acceptoffer": {
        const [i, j] = arg.split("-").map(Number),
          hit = matches(plan, i, viewDays).find((x) => x.j === j);
        if (!hit)
          return warn("Availability changed. Check the directory again.");
        const t = plan.planner.tasks[i],
          o = hit.o;
        if (go === "invite")
          return popup(
            "Review before sending",
            `<p>This draft leaves out private notes, names of dependants and amounts. Only share the details you have permission to disclose.</p><textarea rows="5" aria-label="Request">${e("Hi " + o.name + ", could you help with " + t.area.toLowerCase() + " at " + t.time + " for " + t.minutes + " minutes? " + t.repeat + " from " + t.date + ". Please confirm which dates you can cover.")}</textarea>${sendOptions()}`,
          );
        if (
          hit.count !== hit.total ||
          !confirm(
            "Has " +
              o.name +
              " explicitly agreed to replace " +
              (t.backup || "the current arrangement") +
              " for " +
              t.title +
              " on EVERY occurrence, including dates outside this window?",
          )
        )
          return;
        const next = structuredClone(plan),
          task = next.planner.tasks[i];
        task.backup = o.name;
        task.state = "Confirmed";
        if (normal(task.alternate || "") === normal(o.name))
          delete task.alternate;
        return persist(next, () => board.daily());
      }
      case "sim":
        return simulate(+arg);
      case "finance":
        return page(finance(plan, btn, tag), "finance");
      case "legacy":
      case "brief":
        briefKind = go === "legacy" ? "legacy" : arg;
        return page(
          handover(plan, go === "legacy" ? "legacy" : arg, btn, tag),
          go,
        );
      case "clip":
        return navigator.clipboard
          .writeText(b.closest("article").querySelector("textarea").value)
          .then(
            () => warn("Copied. Share only with the intended recipient."),
            () => warn("Select and copy the draft manually."),
          );
      case "checkin":
        return checkin();
      case "stopcheck": {
        const next = { ...plan };
        delete next.check;
        return persist(next, () => board.daily());
      }
      case "assign": {
        const t = plan.planner.tasks[arg];
        return popup(
          "Record a reply from " + e(t.alternate),
          `<p>${e(t.title)} · ${t.repeat} from ${t.date}. Recording a request or confirmation replaces the primary helper for all dates. A decline removes this alternative and keeps the original arrangement.</p><form id="reply" data-i="${arg}"><label>Actual response<select name="state"><option value="Asked">Asked, waiting for a reply</option><option value="Confirmed">Agreed to every occurrence</option><option value="Declined">Declined</option></select></label><label class="check"><input type="checkbox" required>I contacted this person directly.</label>${submit("Record response")}</form>`,
        );
      }
    }
  }
  if (canWrite() && circle.actions.includes(go)) {
    const stamp = epoch;
    busy = true;
    circle
      .action(go, arg)
      .catch(() => {
        if (epoch === stamp)
          warn("Unable to save. Reopen this plan and try again.");
      })
      .finally(() => {
        if (epoch === stamp) busy = false;
      });
    return;
  }
  if (
    canWrite() &&
    [
      "today",
      "all",
      "task",
      "bill",
      "area",
      "tick",
      "delete",
      "request",
      "fallback",
      "copy",
      "remind",
      "stress",
      "trip",
      "capture",
      "fill",
      "idea",
      "calendar",
      "month",
      "tomorrow",
    ].includes(go)
  ) {
    const stamp = epoch;
    busy = true;
    board
      .action(go, arg)
      .catch(() => {
        if (epoch === stamp)
          warn(
            "Could not complete this action. Check permissions or try reopening the guide.",
          );
      })
      .finally(() => {
        if (epoch === stamp) busy = false;
      });
    return;
  }
  switch (go) {
    case "home":
      return plan ? (canWrite() ? board.daily() : guide()) : home();
    case "privacy":
      return privacy();
    case "close":
      return close();
    case "create":
      return create();
    case "unlock":
    case "file":
    case "restore":
      return unlock(go);
    case "demo":
      plan = demo();
      mode = "demo";
      return board.daily();
    case "guide":
      return guide();
    case "edit":
      return edit(arg);
    case "ask":
      return ask();
    case "query":
      return ask(arg);
    case "practice":
      return practise();
    case "run":
      rehearsal = { index: Number(arg), pos: 0, gaps: [] };
      return step();
    case "reveal":
      return step(true);
    case "clear":
    case "gap":
      if (go === "gap")
        rehearsal.gaps.push(exercises()[rehearsal.index][2][rehearsal.pos]);
      rehearsal.pos++;
      if (
        canWrite() &&
        rehearsal.pos === exercises()[rehearsal.index][2].length
      ) {
        const record = {
          name: current().name,
          day: localDay(),
          clear: !rehearsal.gaps.length,
        };
        return persist(
          {
            ...plan,
            drills: [
              record,
              ...(plan.drills || []).filter((d) => d.name !== record.name),
            ].slice(0, 100),
          },
          () => step(),
        );
      }
      return step();
    case "preset":
      return share(Number(arg));
    case "share":
      return share();
    case "encrypt":
    case "backup":
      return exportFile(go === "backup");
    case "print":
      return window.print();
    case "remove":
      if (confirm("Remove this answer from the guide?")) {
        busy = true;
        change(arg, "")
          .catch(() => warn("Could not save. Reopen this guide."))
          .finally(() => {
            busy = false;
          });
      }
      return;
    case "erase":
      snapshot = saved();
      return popup(
        "Erase entire circle?",
        `<p>This deletes all profiles, tasks, learning examples and care notes in this browser. It does not erase downloaded copies. There is no undo.</p><form id="erase"><label>Type ERASE to confirm<input name="confirm" required></label>${submit("Permanently erase")}</form>`,
      );
  }
});
document.addEventListener("input", (event) => {
  if (
    event.target.name === "answer" ||
    event.target.closest(".review article textarea")
  )
    dirty = true;
});
for (const event of ["input", "pointerdown", "keydown"])
  document.addEventListener(event, arm);
modal.addEventListener("cancel", (event) => {
  event.preventDefault();
  if (!busy) close();
});
window.addEventListener("pagehide", reset);
window.addEventListener("storage", (event) => {
  if (event.key === storage || event.key === null) reset();
});
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && (plan || modal.open) && Date.now() >= deadline)
    return reset();
  if (document.hidden && ["own", "file"].includes(mode)) reset();
});
async function writePlan(next) {
  if (mode === "demo") {
    plan = next;
    return true;
  }
  return mode === "own" && (await save(next, session, snapshot));
}
const circle = circleUI({
  plan: () => plan,
  profile: current,
  select: selectProfile,
  write: writePlan,
  guide,
  ask,
  share,
  page,
  popup,
  close,
  warn,
  btn,
  tag,
  edit,
  practise,
  task: (...args) => board.link(...args),
  daily: () => board.daily(),
  demo: () => mode === "demo",
});
const board = dashboard({
  refreshView() {
    if (screen === "alerts") page(alertPage(plan), "alerts");
    else if (screen === "community") directory();
    else if (screen === "finance") page(finance(plan, btn, tag), "finance");
    else if (screen === "sim") simulate(horizon);
    else if (screen === "brief" || screen === "legacy")
      page(handover(plan, briefKind, btn, tag), screen);
    else return false;
    return true;
  },
  returnToGuide: guide,
  subject: current,
  learning: () => train(plan),
  careBrief: () => circle.brief(),
  focus: selectProfile,
  getPlan: () => plan,
  page,
  popup,
  warn,
  close,
  isDemo: () => mode === "demo",
  async write(planner) {
    const next = { ...plan, planner };
    if (mode === "demo") {
      plan = next;
      return true;
    }
    if (mode !== "own") return false;
    return save(next, session, snapshot);
  },
});
home();
function supportLink() {
  if (window.location.hash === "#support" && !plan && !modal.open)
    popup(
      "Offer your support",
      `<p>Only respond if you know the sender. You can decline by replying directly. No account or access to a plan is required.</p>${offerForm(true)}`,
    );
}
window.addEventListener("hashchange", supportLink);
supportLink();
