import {
  buildGraph,
  people,
  train,
  adapt,
  ontology,
  types,
  typeFor,
} from "./ontology.js";
import { normal, localDay, plus, analyse, leverage } from "./planner.js";
import { escapeHTML as e, topics } from "./core.js";
const mark = (x) =>
  `<span class="face ${x.type}">${e(x.name.slice(0, 1).toUpperCase())}</span>`;
const item = (x, k) => adapt(topics, x.type).find((t) => t[0] === k);
const role = { Person: "Family", Team: "Work", Household: "Home", Pet: "Pets" };
const badge = (n, label) =>
  `<div><strong>${n}</strong><small>${label}</small></div>`;
const when = (d) =>
  new Date(d + "T12:00:00Z").toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
export function circleUI({
  plan,
  profile,
  select,
  write,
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
  task,
  daily,
  demo,
}) {
  const list = () => people(plan());
  const tasks = () => plan().planner?.tasks || [];
  const idOf = (name) =>
    list().findIndex((x) => normal(x.name) === normal(name));
  const person = (id) => btn("person:" + id, "Open guide", "outline");
  const actions = [
    "circle",
    "person",
    "learn",
    "forget",
    "newperson",
    "routine",
    "insights",
    "now",
    "handoff",
    "unlearn",
    "removeprofile",
    "standby",
    "card",
    "printcard",
    "dropcard",
    "later",
  ];
  function picker() {
    return `<form id="searchCircle" class="row compact"><select aria-label="Choose profile" name="pick">${list()
      .map(
        (p, i) =>
          `<option value="${i}" ${normal(p.name) === normal(profile().name) ? "selected" : ""}>${e(p.name)} · ${p.type}</option>`,
      )
      .join(
        "",
      )}</select><button type="submit" class="outline">Switch profile</button></form>`;
  }
  function onboard() {
    const x = profile(),
      id = idOf(x.name);
    const first = x.type === "Person" ? "voice" : "first";
    page(
      `<section class="narrow">${tag("Build a first handover")}<h2>Start with ${e(x.name)}</h2><p>One useful detail, one responsibility and one agreed backup are enough to begin. You can return to this guide at any time.</p>
  <div class="path">${btn("edit:" + first, "1 · " + item(x, first)[2])}
  ${btn("routine:" + id, "2 · Add a routine and its backup")}
  ${btn("edit:contacts", "3 · Record who to contact if plans change")}</div>
  ${btn("guide", "Open the full guide", "primary")} ${btn("circle", "See my circle", "quiet")}</section>`,
      "circle",
    );
  }
  function connection(x) {
    const label = x.events.length
      ? x.gaps.length
        ? x.gaps.length +
          (x.gaps.length === 1 ? " gap this week" : " gaps this week")
        : "Weekly cover agreed"
      : "No open tasks this week";
    return `<button class="profile" data-go="person:${x.id}"><div class="identity">${mark(x)}<div><h3>${e(x.name)}</h3><small>${x.type} · ${x.links.length} routines</small></div></div>
  <p>${e(x.notes.voice?.text || x.notes.first?.text || "Add what a new helper should know first.")}</p>
  <div class="pill ${x.gaps.length ? "amber" : ""}">${label}</div>
  <small>${x.missing.length ? x.missing.length + " key notes to add" : "Key notes recorded"} · Open guide</small></button>`;
  }
  function circle() {
    const { nodes } = buildGraph(plan());
    page(
      `<section class="heading"><div>${tag("Care circle")}<h2>Who relies on you?</h2><p>Each profile keeps its own routines, trusted contacts and handover. Open one to prepare for a change of care.</p></div>${btn("newperson", "+ Add profile", "primary")}</section>
  <div class="grid">${nodes.map(connection).join("")}</div>
  <p class="tip">Profiles also appear when you name someone in a task. Give different people distinct aliases. Work and personal records share one encrypted vault.</p>
  <div class="row">${btn("card", "Emergency contact card")}${btn("insights", "See who relies on each backup")}${demo() ? "" : btn("backup", "Back up entire circle") + btn("erase", "Erase entire local circle", "danger")}</div>`,
      "circle",
    );
  }
  function brief() {
    const { nodes, stats } = buildGraph(plan());
    const target =
      nodes.find((x) => x.gaps.some((g) => g.i === stats.priority[0]?.i)) ||
      nodes.find((x) => x.gaps.length) ||
      nodes.find((x) => x.missing.length) ||
      nodes[0];
    const x = target;
    const next = x.gaps.find((g) => g.i === stats.priority[0]?.i) || x.gaps[0];
    const k = next?.topic || "voice";
    const note = x.notes[k] || x.notes.voice || x.notes.first;
    return `<section class="spot"><div class="spotmain">${tag("Your next handover")}<div class="identity">${mark(x)}<h3>${e(x.name)}</h3></div>
  <p>${note ? "“" + e(note.text.slice(0, 190)) + (note.text.length > 190 ? "…" : "") + "”" : "What should a helper know before stepping in?"}</p>
  ${person(x.id)} ${btn("handoff:" + x.id, "Prepare handover", "quiet")}</div>
  <div class="spotnext">${tag("Next seven days")}<h3>${nodes.filter((x) => x.gaps.length).length} profiles with gaps</h3><p>${stats.gaps.length} open cover gaps across ${stats.list.length} commitments. ${nodes.filter((x) => x.missing.length).length} profiles need key notes.</p>${btn("circle", "View my circle", "outline")} ${btn("newperson", "Add profile", "quiet")}</div></section>`;
  }
  function schedule(p) {
    const x = buildGraph(plan()).nodes[idOf(p.name)];
    return `<section class="schedule"><div>${tag("Routines & backup · next seven days")}<h3>${x.gaps.length ? x.gaps.length + " commitments need cover" : x.events.length ? "Scheduled cover in place" : "What needs to happen?"}</h3>
  ${x.links
    .map((i) => {
      const t = tasks()[i],
        g = x.gaps.find((g) => g.i === i);
      return `<div class="slot"><div><b>${e(t.title)}</b><small>${t.time} · ${t.repeat} · ${e(t.backup || "No backup")} · ${g?.reason || t.state}</small></div>${btn("task:" + i, "Edit", "mini")}</div>`;
    })
    .join("")}${btn("routine:" + x.id, "+ Add routine", "outline")}</div>
  <div>${tag("Before someone steps in")}<h3>${x.missing.length ? "What’s missing?" : "Key notes available"}</h3>
  ${x.missing.map((k) => btn("edit:" + k, "Add " + item(x, k)[1].toLowerCase(), "outline")).join("") || "<p>Confirm that these notes are still right. Practise together before handing over.</p>"}
  ${btn("practice", "Try a rehearsal", "quiet")}</div></section>
  <div class="heading"><h3>${p.type === "Person" ? "In their own words" : "Instructions for a helper"}</h3>${x.id > 0 && plan().circle?.some((t) => normal(t.name) === normal(x.name)) ? btn("removeprofile:" + x.id, "Delete profile notes", "danger") : ""}</div>`;
  }
  function add() {
    popup(
      "Add to your circle",
      `<form id="addProfile"><p>Give each person, pet, household or team a distinct name. Choose a type to tailor their guide.</p><label>Name or alias<input required name="alias" maxlength="40"></label><label>Type<select name="type">${types.map((t) => "<option>" + t + "</option>").join("")}</select></label>
  <label class="check"><input type="checkbox" required>I have permission to keep these details here.</label><button type="submit" class="primary">Start their guide</button></form>`,
    );
  }
  function insights() {
    const { nodes, stats, edges } = buildGraph(plan());
    const best = leverage(stats)[0];
    const helpers = [...new Set(stats.list.map((x) => x.who).filter(Boolean))];
    const model = train(plan());
    const rows = helpers
      .map((who) => {
        const xs = stats.list.filter((t) => t.who === who);
        const names = [...new Set(xs.map((t) => t.person || "Unlinked"))];
        const lost = xs.filter((t) => !t.reason).length;
        return {
          lost,
          markup: `<div class="flow"><b>${e(xs[0].backup)}</b><div>${e(names.join(" · "))}<small>${xs.length} assigned · ${xs.length - lost} gaps</small></div>${btn("standby:" + helpers.indexOf(who), "Test absence · " + lost + " covered", "mini")}</div>`,
        };
      })
      .sort((a, b) => b.lost - a.lost);
    page(
      `<section class="heading"><div>${tag("Insights · Next seven days")}<h2>Where does care depend on one person?</h2><p>Cover and instructions are checked separately. A booking can have a helper and still be missing a crucial care note.</p></div></section>
  <section class="numbers">${badge(stats.covered + " / " + stats.list.length, "Covered commitments")}${badge(nodes.filter((x) => x.gaps.length).length, "Profiles with gaps")}${badge(nodes.filter((x) => !x.missing.length).length + " / " + nodes.length, "Key notes present")}${badge(stats.gaps.filter((x) => x.reason === "Overlap").length, "Overlapping commitments")}</section>
  <div class="layout"><section><h3>Backup dependencies</h3><small>Test what would happen if a helper could not come. The count shows commitments that would lose their current cover.</small>
  ${rows.map((x) => x.markup).join("") || "<p>No named helpers yet. Add a routine and agree its backup.</p>"}
  <h3 class="periodlabel">Care gaps by profile</h3>${nodes.map((x) => `<div class="flow"><b>${e(x.name)}</b><div>Gaps · ${x.gaps.length} &nbsp; Missing notes · ${x.missing.length}<small>${x.missing.map((k) => item(x, k)[1]).join(" · ") || "Review with the person"}</small></div>${btn("person:" + x.id, "Review", "mini")}</div>`).join("")}
  </section><aside>${best ? `<article class="gain">${tag("What if?")}<h3>${best.gain} fewer gaps</h3><p>Giving “${e(tasks()[best.i].title)}” to a separate available person could also remove clashes for others. Confirm before changing cover.</p>${btn("task:" + best.i, "Review responsibility")}</article>` : ""}
  <article>${tag("Your local AI")}<h3>${plan().learning ? "Learning from " + model.records.length + " examples" : "Personal learning is off"}</h3>
  <p>With permission, the app trains a small topic classifier from task titles and labels you approve. It suggests which care note to check. No free-text care answers are training examples.</p>
  ${btn("learn", plan().learning ? "Pause learning" : "Enable local learning", "outline")}
  <form id="probe"><label>Try a routine title<input name="text" maxlength="110" required placeholder="Collect groceries"></label><label>Profile type<select name="type">${types.map((x) => "<option>" + x + "</option>").join("")}</select></label><button type="submit" class="outline">Explain suggestion</button><p id="explain" role="status"></p></form>
  <details><summary>How the model works</summary><p>MiniLM matches meaning. A separate local classifier learns your wording whenever an approved routine changes. It never confirms a helper or invents instructions. Pausing keeps your labels. Forgetting removes approval from all examples.</p><p>${edges.length} relationships connect profiles, tasks, helpers and notes in this plan.</p></details>
  ${tasks()
    .map((t, i) =>
      t.learn
        ? `<div class="example">${e(t.title)} · ${e(t.topic)} ${btn("unlearn:" + i, "Forget", "mini")}</div>`
        : "",
    )
    .join("")}
  ${tasks().some((t) => t.learn) ? btn("forget", "Forget all training examples", "danger") : ""}</article></aside></div>`,
      "insights",
    );
  }
  function takeover(tomorrow = false) {
    const from = localDay();
    const { stats, nodes } = buildGraph(
      plan(),
      from,
      plus(from, tomorrow ? 6 : 1),
    );
    const list = [...stats.list].sort(
      (a, b) =>
        Number(!!b.reason) - Number(!!a.reason) ||
        Number(b.urgent) - Number(a.urgent) ||
        a.start - b.start,
    );
    const keys = [...new Set(list.map((t) => t.i))];
    page(
      `<section class="heading"><div>${tag("Unexpected absence · Manual coordination")}<h2>Who needs help first?</h2><p>Contact trusted people directly. This page sends no alerts and cannot detect emergencies. In immediate danger, contact local emergency services first.</p></div></section>
  <div class="row">${btn("now", "Today & tomorrow", tomorrow ? "outline" : "here")}${btn("later", "Next 7 days", tomorrow ? "here" : "outline")}${btn("trip", "Plan a longer absence")}</div>
  <section class="numbers">${badge(stats.gaps.length, "Uncovered occurrences")}${badge(stats.gaps.filter((t) => t.urgent).length, "Priority gaps")}${badge(stats.covered, "Covered on record")}${badge(nodes.filter((x) => x.events.length).length, "Profiles affected")}</section>
  <article class="standby"><div><h3>What if you cannot call anyone?</h3><p>Prepare a wallet card in advance. Give your coordinator an encrypted handover and agree how to reach a second contact.</p></div>${btn("card", "Prepare wallet card", "outline")}</article>
  <p>Open commitments for the selected days, including earlier unfinished tasks. Check actual availability first. Changes to a recurring task apply to its whole series.</p>
  <div class="grid">${
    keys
      .map((i) => {
        const t = list.find((x) => x.i === i),
          id = idOf(t.person),
          x = nodes[id];
        return `<article class="urgent">${tag(when(t.day) + " · " + t.time + " · " + (t.reason || "Agreed"))}<h3>${e(t.person || t.area)}</h3><b>${e(t.title)}</b>
   <p>${e(t.backup || "No backup named")} · ${t.state}</p>
   ${x?.notes.contacts ? `<details><summary>Contact instructions</summary><p>${e(x.notes.contacts.text)}</p></details>` : "<small>No contact instructions saved.</small>"}
   <div class="row">${btn("request:" + i, "Draft request", "outline")}${t.alternate ? btn("fallback:" + i, "Ask " + e(t.alternate) + " instead", "outline") : ""}${btn("task:" + i, "Update cover", "quiet")}</div>
   ${id >= 0 ? btn("handoff:" + id, "Prepare handover", "primary") : btn("task:" + i, "Link a profile")}</article>`;
      })
      .join("") ||
    "<article>No open commitments here. Check that the schedule is complete.</article>"
  }</div>`,
      "now",
    );
  }
  async function submit(form, data) {
    if (form.id === "probe") {
      const type = data.get("type"),
        result = train(plan()).predict(data.get("text"), type);
      document.querySelector("#explain").textContent = result
        ? "Try “" +
          item({ type }, result.topic)[1] +
          "”. Matched " +
          result.terms.join(", ") +
          ". " +
          (result.used
            ? result.used + " approved example(s) contributed."
            : "Built-in vocabulary only.") +
          " No changes saved."
        : "No clear topic. Choose the relevant note yourself. No changes saved.";
      return;
    }
    if (form.id === "wallet") {
      const card = {
        first: data.get("first").trim(),
        second: data.get("second").trim(),
        review: localDay(),
      };
      if (!card.first) return warn("Add an agreed contact first.");
      if (!(await write({ ...plan(), card }))) return;
      close();
      page(
        `<div class="printable narrow"><article class="wallet">${tag(demo() ? "Practice card · Fictional" : "IfTomorrow · Contact card")}<h3>Someone depends on me.</h3><p>If I can’t communicate, please tell my contact that I may be unable to provide care.</p><b>${e(card.first)}</b><p>${card.second ? "If unavailable, try " + e(card.second) : ""}</p><small>Reviewed ${e(card.review)} · No automatic alerts</small></article><div class="noPrint"><p>Check each number together. Keep a copy in your wallet and replace it after any change.</p>${btn("printcard", "Print card", "primary")}${btn("now", "Back to cover", "quiet")}</div></div>`,
        "now",
      );
      return;
    }
    if (form.id === "searchCircle") {
      select(Number(data.get("pick")));
      return ask();
    }
    const name = data.get("alias").trim();
    if (!name || idOf(name) >= 0)
      return warn(
        "Please use a distinct alias. Existing profiles are in Care circle.",
      );
    if ((plan().circle || []).length >= 24)
      return warn("This version supports 24 additional saved guides.");
    const next = {
      ...plan(),
      circle: [
        ...(plan().circle || []),
        { name, type: data.get("type"), notes: {} },
      ],
    };
    if (await write(next)) {
      close();
      select(idOf(name));
      onboard();
    }
  }
  async function action(go, arg) {
    const id = Number(arg);
    switch (go) {
      case "circle":
        return circle();
      case "now":
      case "later":
        return takeover(go === "later");
      case "insights":
        return insights();
      case "card": {
        const c = plan().card;
        popup(
          "Emergency contact card",
          `<p>This printed card is visible to whoever finds it. Include only details the contacts have agreed to share. Never include a passphrase or a dependent’s location.</p><form id="wallet"><label>First contact and phone<input name="first" maxlength="100" required value="${e(c?.first || "")}"></label><label>Second contact and phone<input name="second" maxlength="100" value="${e(c?.second || "")}"></label><label class="check"><input required type="checkbox">The contacts agree to appear on this card.</label><button type="submit" class="primary">Save &amp; preview card</button></form>${c ? btn("dropcard", "Remove card details", "danger") : ""}`,
        );
        return;
      }
      case "dropcard": {
        const next = { ...plan() };
        delete next.card;
        if (await write(next)) {
          close();
          circle();
        }
        return;
      }
      case "printcard":
        return window.print();
      case "newperson":
        return add();
      case "person":
        select(id);
        return guide();
      case "handoff":
        select(id);
        return Object.keys(profile().notes).length ||
          tasks().some((t) => normal(t.person) === normal(profile().name))
          ? share()
          : onboard();
      case "routine":
        select(id);
        return task("add", profile().name, role[profile().type]);
      case "standby": {
        const helpers = [
          ...new Set(
            buildGraph(plan())
              .stats.list.map((x) => x.who)
              .filter(Boolean),
          ),
        ];
        return task("test", helpers[id]);
      }
      case "removeprofile": {
        const x = list()[id];
        if (
          !confirm(
            "Delete all notes for " +
              x.name +
              "? Any linked tasks will remain and still show the alias.",
          )
        )
          return;
        const next = {
          ...plan(),
          circle: plan().circle.filter(
            (p) => normal(p.name) !== normal(x.name),
          ),
        };
        if (await write(next)) {
          select(0);
          circle();
        }
        return;
      }
      case "learn":
      case "forget":
      case "unlearn": {
        const next = structuredClone(plan());
        if (go === "learn") next.learning = !next.learning;
        else if (go === "forget") {
          if (
            !confirm(
              "Remove training approval from all tasks? Your saved tasks and care notes stay in place.",
            )
          )
            return;
          next.planner.tasks.forEach((t) => {
            if (t.topic) t.learn = false;
          });
        } else next.planner.tasks[id].learn = false;
        if (await write(next)) insights();
      }
    }
  }
  return { actions, action, submit, schedule, picker, brief, onboard };
}
