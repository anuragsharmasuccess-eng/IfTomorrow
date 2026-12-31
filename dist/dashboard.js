import { sendOptions } from "./support.js";
import { overview, breakdown } from "./network.js";
import { kpis } from "./resilience.js";
import { people, adapt, typeFor, ontology } from "./ontology.js";
import {
  leverage,
  analyse,
  areas,
  states,
  repeats,
  draft,
  localDay,
  plus,
  verifyPlanner,
  calendar,
  normal,
} from "./planner.js";
import { escapeHTML as e, topics } from "./core.js";

const $ = (s) => document.querySelector(s);
const btn = (code, label, style = "secondary") =>
  `<button type="button" class="${style}" data-go="${code}">${label}</button>`;
const stamp = (d) =>
  new Date(d + "T12:00:00Z").toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
const tag = (t) => `<div class="tag">${t}</div>`;
const options = (items, v) =>
  items
    .map(
      (t) =>
        `<option ${String(t) === String(v) ? "selected" : ""}>${t}</option>`,
    )
    .join("");
const field = (name, label, choices, v) =>
  `<label>${label}<select name="${name}">${options(choices, v)}</select></label>`;
const metric = (v, t) => `<div><strong>${v}</strong><small>${t}</small></div>`;

export function dashboard({
  getPlan,
  subject,
  learning,
  careBrief,
  returnToGuide,
  refreshView,
  write,
  page,
  popup,
  close,
  warn,
  isDemo,
}) {
  let worker,
    range = "today",
    staged = null,
    tripResult = null,
    lastSpec = null;
  const read = () => getPlan().planner || { tasks: [], trip: null };
  const tasks = () => read().tasks;
  function stop() {
    worker?.terminate();
    worker = null;
    staged = null;
    tripResult = null;
    lastSpec = null;
  }
  function run(data, callback) {
    worker?.terminate();
    const area = $("#intelligence");
    area.innerHTML =
      '<p class="thinking" role="status">Comparing wording on this device… First use loads about 34 MB.</p>';
    let w, timer;
    function finish(result) {
      clearTimeout(timer);
      if (worker !== w) return;
      if (!area.isConnected) {
        w?.terminate();
        worker = null;
        return;
      }
      w?.terminate();
      worker = null;
      callback(result, area);
    }
    try {
      worker = w = new Worker(new URL("./worker.js", import.meta.url), {
        type: "module",
      });
      w.onmessage = (event) => finish(event.data);
      w.onerror = () => finish(null);
      timer = setTimeout(() => finish(null), 60000);
      w.postMessage(data);
    } catch {
      worker = null;
      w = null;
      finish(null);
    }
  }
  function linked(t) {
    const id = people(getPlan()).findIndex(
      (p) => normal(p.name) === normal(t.person),
    );
    return id >= 0 ? btn("person:" + id, e(t.person) + " · guide", "mini") : "";
  }
  function line(x, done = false) {
    const state = done ? "Done" : x.reason || "Covered";
    return `<div class="task"><div class="when">${x.time}<small>${stamp(x.day)}</small></div><div class="body"><b>${e(x.title)}</b><small>${x.area}${x.person ? " · " + e(x.person) : ""} · ${x.minutes} min${x.urgent ? " · Priority" : ""}</small>
  <small>${x.backup ? "Backup · " + e(x.backup) : "No backup named"}</small></div>
  <span class="pill ${!done && x.reason ? "amber" : ""}">${state}</span>
  <div class="controls">${linked(x)}${x.day === localDay() && range === "today" ? btn("tick:" + x.i, done ? "Undo" : "Done", "mini") : ""}${btn("task:" + x.i, "Edit", "mini")}</div></div>`;
  }
  function weekly(stats, start) {
    return `<div class="week">${Array.from({ length: 7 }, (_, i) => {
      const d = plus(start, i),
        n = stats.list.filter((x) => x.day === d).length,
        g = stats.gaps.filter((x) => x.day === d).length;
      return `<div title="${n - g} covered out of ${n}"><small>${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][new Date(d + "T12:00Z").getUTCDay()]}</small><div class="column"><svg viewBox="0 0 16 60" width="22" height="75" aria-hidden="true"><rect width="16" height="60" fill="#edf0ec" rx="4"/><rect y="${60 - (n ? (60 * (n - g)) / n : 0)}" width="16" height="${n ? (60 * (n - g)) / n : 0}" fill="#237265" rx="3"/></svg></div>${n ? Math.round(((n - g) / n) * 100) + "%" : "–"}</div>`;
    }).join("")}</div>`;
  }
  function daily(tab = "today") {
    range = tab;
    const now = localDay(),
      arr = tasks(),
      today = analyse(arr, now, now, read().trip || ""),
      stats = analyse(arr, now, plus(now, 6), read().trip || ""),
      top = stats.load[0];
    const first = today.priority[0] || stats.priority[0];
    const done = arr.flatMap((x, i) =>
      x.done === now ? [{ ...x, i, day: now }] : [],
    );
    const overdue = arr.filter(
      (x) => x.repeat === "Once" && x.date < now && !x.done,
    );
    const full = tab === "all";
    const items = full
      ? arr
          .map(
            (t, i) =>
              `<div class="task"><div class="body"><b>${e(t.title)}</b><small>${t.area} · ${t.date} · ${t.time} · ${t.repeat} · ${t.backup ? e(t.backup) + " / " : ""}${t.state}${t.repeat === "Once" && t.done ? " · Completed" : t.repeat === "Once" && t.date < now ? " · Past date" : ""}</small></div>${btn("task:" + i, "Edit", "mini")}</div>`,
          )
          .join("")
      : today.list.map((x) => line(x)).join("") +
        done.map((x) => line(x, true)).join("");
    const message = first
      ? `${stamp(first.day)} at ${first.time} · ${e(first.title)}`
      : stats.list.length
        ? "The next seven days have named cover."
        : "Review upcoming commitments.";
    let advice = first
      ? {
          Away: "This backup is away during your saved trip. Agree another arrangement.",
          Overlap:
            "Bookings overlap for " +
            e(first.backup) +
            ". Ask another person or change the time.",
          Asked:
            "You’ve asked " +
            e(first.backup) +
            ". Check their reply before relying on them.",
          Declined: "The named backup declined. Arrange another person.",
          Unassigned: "Choose someone who can step in and ask them to confirm.",
        }[first.reason]
      : stats.list.length
        ? "Check the agreed arrangements with each person."
        : "Describe your day and review the suggested tasks.";
    page(
      `${full ? "" : `<div id="supportMap">${overview(getPlan())}</div>` + `<details class="panel"><summary>My resilience score</summary>${breakdown(getPlan())}</details><details class="panel"><summary>Plan an absence</summary>${kpis(getPlan(), btn, tag)}</details>`}<section id="daily" class="brief"><div>${tag("Daily brief · " + new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" }))}<h2>${today.list.length ? today.list.length + " left today." : "A fresh look at today."}</h2><p>${message}</p><p class="tip">${advice}</p><div class="row">${first ? btn("task:" + first.i, "Review cover", "primary") : ""}${btn("capture", "Describe my day", first ? "secondary" : "primary")}</div></div><img alt="" src="valley.svg"></section>
  ${careBrief()}<section class="numbers">${metric(new Set(arr.map((x) => normal(x.person)).filter(Boolean)).size, "People, groups & pets")}${metric(stats.covered + " / " + stats.list.length, "Covered · next 7 days")}${metric(stats.gaps.filter((x) => x.urgent).length, "Priority gaps · 7 days")}${metric(done.length, "Completed today")}</section>
  <div class="layout"><section><div class="row compact">${btn("today", "Day list", full ? "quiet" : "here")}${btn("all", "All tasks", full ? "here" : "quiet")}${btn("task:new", "+ Add task", "outline")}</div>
  ${overdue.length ? btn("all", overdue.length + " past one-off tasks to check", "danger") : ""}
  <div class="list">${items || "<p>No tasks here. Add one or use Describe my day.</p>"}</div>
  <div class="row compact">${btn("remind", "Daily reminder (.ics)", "outline")}${isDemo() ? "" : btn("backup", "Backup guide & tasks", "quiet")}</div><small>Cover is your record of an agreement, checked for scheduling clashes. This app never contacts anyone automatically.</small></section>
  <aside><article>${tag("Backup cover")}<h3>The week ahead</h3>${weekly(stats, now)}<small>Share of open commitments with confirmed, non-overlapping cover. A dash means no tasks.</small>
  ${top ? `<p class="tip">If ${e(top.name)} is unavailable, ${top.count} covered commitments lose their backup.</p>${btn("stress", "Test this absence", "quiet")}` : ""}</article>
  <article>${tag("Time away")}<h3>${read().trip ? stamp(read().trip.from) + " – " + stamp(read().trip.to) : "Planning a holiday?"}</h3><p>Check who can step in if your return is delayed.</p>${btn("trip", "Review holiday cover")}</article></aside></div>`,
      "today",
    );
  }
  function capture() {
    popup(
      "Describe your day",
      `<form id="capture"><p>Paste selected reminders or calendar text. One commitment per line, up to eight. Use aliases. Leave out confidential work and health details.</p><textarea rows="5" required maxlength="1000" name="lines" placeholder="Walk the dog daily at 7am&#10;Collect Dad on Monday at 16:00&#10;Team meeting tomorrow at 10am"></textarea>
  <small>AI suggests categories. Use Insights to personalise note suggestions. Timing comes from simple date rules. Review each task before saving. No microphone or calendar access.</small><div class="row"><button type="submit" class="primary">Suggest tasks</button>${btn("fill", "Try example", "quiet")}</div></form><div id="intelligence"></div>`,
    );
  }
  function editor(index, idea, linkedName, linkedArea) {
    const task = { ...(idea || tasks()[index] || draft("")) };
    if (linkedName) {
      task.person = linkedName;
      task.area = linkedArea;
    }
    const choices = people(getPlan())
      .map((p) => `<option value="${e(p.name)}">${p.type}</option>`)
      .join("");
    const id = idea ? "idea" : index;
    popup(
      idea
        ? "Check this suggestion"
        : index === "new"
          ? "Add a responsibility"
          : "Edit responsibility",
      `<form id="task" data-index="${id}">
  ${idea ? "<p>Check the category, first date and time. A missing date defaults to today.</p>" : ""}
  <label>Responsibility<input required name="title" maxlength="110" value="${e(task.title)}"></label>
  <div class="pair">${field("area", "Area", areas, task.area)}<label>Who relies on you?<input maxlength="40" name="person" list="aliases" placeholder="Existing or new alias" value="${e(task.person)}"><datalist id="aliases">${choices}</datalist></label>
  <label>First date<input type="date" min="2000-01-01" max="2099-12-31" name="date" required value="${task.date}"></label>
  <label>Start time<input type="time" name="time" required value="${task.time}"></label>
  ${field("minutes", "Duration (min)", [15, 30, 45, 60, 90, 120], task.minutes)}${field("repeat", "Repeat", repeats, task.repeat)}
  <label>Backup name<input name="backup" maxlength="40" value="${e(task.backup)}" placeholder="One agreed alias"></label>${field("state", "Cover status", states, task.state)}</div>
  <label>Handover instructions<textarea name="instruction" maxlength="1000" rows="3" placeholder="What must happen next? Where are the approved instructions?">${e(task.instruction || "")}</textarea></label><small>Review on each save. Leave out access credentials, confidential information and account details.</small>
  <label id="amountField">Payment per occurrence (£)<input type="number" name="amount" min="0" max="100000000" step="0.01" value="${task.amount ?? ""}"></label>
  <label>Estimated extra cost if uncovered (£, optional)<input type="number" name="cost" min="0" max="100000000" step="0.01" value="${task.cost ?? ""}"></label>
  <label>Second contact, if the first cannot help<input name="alternate" maxlength="40" value="${e(task.alternate || "")}" placeholder="Optional alias"></label>
  <div id="training"></div>
  <small>Use the same alias across tasks. Confirmed applies to every occurrence. Recheck with the person after changes.</small>
  <label class="check"><input name="urgent" type="checkbox" ${task.urgent ? "checked" : ""}>High priority</label>
  <button type="submit" class="primary">Save task</button></form>
  ${tasks()[index] ? btn("request:" + index, "Draft a cover request") + btn("delete:" + index, "Remove this task", "danger") : ""}`,
    );
    prediction(task);
  }
  function prediction(task) {
    const form = $("#task");
    const show = () => {
      const area = form.elements.area.value,
        target = typeFor(area);
      const model = learning(),
        pred = model.predict(form.elements.title.value, target);
      const list = adapt(topics, target);
      const chosen = task.topic || pred?.topic || "";
      $("#training").innerHTML =
        `<label>Which instructions apply?<select name="topic"><option value="">No linked note</option>${list.map(([k, name]) => `<option value="${k}" ${chosen === k ? "selected" : ""}>${name}</option>`).join("")}</select></label>
     <small>${pred ? "Suggested " + list.find((x) => x[0] === pred.topic)[1] + " from “" + e(pred.terms.join(", ")) + "” · " + (pred.used ? pred.used + " approved examples" : "built-in vocabulary") + ". Verify before saving." : "Choose the care note a new helper will need."}</small>
     ${getPlan().learning ? `<label class="check"><input type="checkbox" name="learn" ${task.learn ? "checked" : ""}>Use this title and chosen topic to train my local model.</label>` : "<small>Personal learning is paused. Manage it under Insights.</small>"}`;
    };
    const updateAmount = () =>
      ($("#amountField").hidden = form.elements.area.value !== "Finance");
    updateAmount();
    form.elements.area.onchange = () => {
      updateAmount();
      show();
    };
    form.elements.title.onchange = show;
    show();
  }
  function holiday(spec = read().trip, stress = false) {
    range = "trip";
    lastSpec = spec;
    const now = localDay(),
      trip = spec || { from: now, to: plus(now, 6), delay: 1, away: "" };
    const { from, to, delay, away } = trip;
    const stats = analyse(tasks(), from, to, away);
    const extended = analyse(tasks(), from, plus(to, delay), away);
    const extra = extended.gaps.filter((x) => x.day > to);
    tripResult = extended.gaps;
    const urgent = stats.gaps.filter((x) => x.urgent);
    const best = leverage(stats)[0];
    const groups = [...new Set(stats.priority.map((x) => x.i))];
    const actions = groups
      .map((i) => {
        const xs = stats.priority.filter((x) => x.i === i);
        return `<div class="issue">${line(xs[0])}<small>${xs.length} affected · ${xs
          .slice(0, 5)
          .map((x) => stamp(x.day))
          .join(
            ", ",
          )}${xs.length > 5 ? " …" : ""}</small>${btn("request:" + i, "Draft request", "quiet")}</div>`;
      })
      .join("");
    page(
      `<section class="heading"><div>${tag("Absence simulator")}<h2>${stress ? "If a backup drops out" : "Before you go"}</h2><p>Test a holiday, a hospital stay or unexpected time away. All dates are inclusive. Use your home timetable throughout.</p></div></section>
  <form id="holiday"><div class="period">
  <label>First day away<input type="date" name="from" value="${from}" required></label><label>Last day away<input type="date" name="to" value="${to}" required></label>
  ${field("delay", "Extra days if delayed", [0, 1, 2, 3, 7], delay)}
  <label>Unavailable backups<input name="away" placeholder="Jo, Sam" maxlength="90" value="${e(away)}"></label></div>
  <div class="row compact"><button type="submit" class="primary">Run &amp; save scenario</button>${btn("tomorrow", "Tomorrow only", "outline")}${btn("month", "Next 30 days", "outline")}</div>
  <small>One saved scenario. Use comma-separated backup names. Test up to 60 days at once. Results below reflect the last run.</small></form>
  ${spec === read().trip ? btn("brief:trip", "Draft holiday handovers", "primary") : ""}<h3 class="periodlabel">${stamp(from)} – ${stamp(to)} · ${stress || !read().trip || spec !== read().trip ? "Simulation" : "Saved scenario"}</h3>
  <section class="numbers">${metric(stats.covered + " / " + stats.list.length, "Covered commitments")}${metric(stats.gaps.length, "Gaps during absence")}${metric(urgent.length, "Priority gaps")}${metric(extra.length, "Extra gaps if delayed")}</section>
  <div class="layout"><section><h3>${groups.length ? "Arrange cover for " + groups.length + " tasks" : stats.list.length ? "No scheduling gaps found" : "No open tasks in this window"}</h3>
  <p>${groups.length ? "Priority first. Each overlapping booking is counted as a gap." : "Review the commitments and confirm availability directly."}</p>
  ${actions || btn("task:new", "Add task")}
  ${extra.length ? "<h3>Delayed return</h3>" + extra.map((x) => line(x)).join("") : ""}
  ${extended.gaps.length ? btn("calendar", "Download gap reminders (.ics)") : ""}
  <small>Calendar entries use generic titles and local times. Check your calendar’s time zone and alert settings after importing. No automatic messages.</small></section>
  <aside>${best ? `<article class="gain">${tag("Largest potential gain")}<h3>${best.gain} fewer gaps</h3><p>Arrange a separate available backup for <b>${e(tasks()[best.i].title)}</b> on every affected date. That could resolve ${best.priority} priority gaps, including clashes cleared elsewhere.</p><small>Assumes a new person who can cover every slot. No agreement has been made.</small><div>${btn("task:" + best.i, "Review task", "outline")}</div></article>` : ""}<article>${tag("Confirmed backup load")}${stats.load.map((x) => `<p><b>${e(x.name)}</b> · ${x.count} tasks<br>${Math.floor(x.minutes / 60)}h ${x.minutes % 60}m</p>`).join("") || "<p>No confirmed cover in this period.</p>"}</article>
  <article>${tag("Before leaving")}<h3>Make a handover</h3><p>Choose the affected profile, then share only the notes its helper needs.</p>${btn("circle", "Choose a profile")}</article></aside></div>`,
      "trip",
    );
  }
  async function store(next) {
    if (!(await write(verifyPlanner(next)))) return;
    close();
    if (refreshView()) return;
    if (range === "profile") {
      range = "today";
      returnToGuide();
    } else if (range === "trip") holiday(lastSpec || read().trip);
    else daily(range);
    warn(
      isDemo()
        ? "Example updated for this session."
        : "Saved in your encrypted guide.",
    );
  }
  function question(query) {
    if (!query) return;
    const docs = [
      ...tasks()
        .filter((x) => normal(x.person) === normal(subject().name))
        .map((x) => ({
          title: x.title,
          text: [x.title, x.area, x.person, x.backup, x.state].join(" "),
          info:
            x.time +
            " · " +
            x.repeat +
            " · " +
            (x.backup || "No backup") +
            " · " +
            x.state,
        })),
      ...adapt(topics, subject().type)
        .filter(([id]) => subject().notes[id])
        .map(([id, title]) => ({
          title,
          text: title + " " + subject().notes[id].text,
          info: subject().notes[id].text,
        })),
    ];
    if (!docs.length) return;
    run({ query, items: docs.map((x) => x.text) }, (result, el) => {
      const hits = result?.[0].filter((r) => r.score >= 0.28) || [];
      el.innerHTML = result
        ? tag("AI · Related tasks & notes") +
          (hits
            .map(
              (r) =>
                `<article><b>${e(docs[r.i].title)}</b><p>${e(docs[r.i].info)}</p></article>`,
            )
            .join("") || "<p>No clear semantic match.</p>")
        : "<p>Local AI unavailable. Topic search still works.</p>";
    });
  }
  async function submit(form, data) {
    const get = (k) => String(data.get(k) || "").trim();
    if (form.id === "capture") {
      const lines = get("lines")
        .split(/\n+/)
        .map((s) => s.trim())
        .filter(Boolean);
      if (
        !lines.length ||
        lines.length > 8 ||
        lines.some((s) => s.length > 110)
      )
        return warn("Enter one to eight lines, up to 110 characters each.");
      staged = lines.map((s) => draft(s));
      run({ items: lines }, (result, el) => {
        el.innerHTML =
          tag(
            result
              ? "AI suggestions · Check before saving"
              : "Timing only · AI unavailable",
          ) +
          staged
            .map((x, i) => {
              const hit = result?.[i]?.[0];
              if (hit) x.area = areas[hit.i];
              return btn(
                "idea:" + i,
                `${e(x.title)} · ${hit ? x.area : "Choose area"} · ${stamp(x.date)} · ${x.time || "Set time"}`,
              );
            })
            .join("");
      });
      return;
    }
    if (form.id === "holiday") {
      const from = get("from"),
        to = get("to");
      if (
        to < from ||
        to > plus(from, 59) ||
        !from.startsWith("20") ||
        !to.startsWith("20")
      )
        return warn("Choose 1–60 days between 2000 and 2099.");
      const trip = { from, to, away: get("away"), delay: Number(get("delay")) };
      lastSpec = null;
      return store({ ...read(), trip });
    }
    if (form.id === "task") {
      const index = form.dataset.index,
        arr = [...tasks()];
      if (!arr[index] && arr.length >= 80)
        return warn("This guide can hold up to 80 tasks.");
      if (
        get("alternate") &&
        (get("alternate").includes(",") ||
          normal(get("alternate")) === normal(get("backup")))
      )
        return warn("Choose a different alias for the second contact.");
      if (get("backup").includes(","))
        return warn("Use one alias without commas.");
      if (!get("title") || (!get("backup") && get("state") !== "Unassigned"))
        return warn("Check the title. Add a backup name for this status.");
      const t = {
        ...draft(get("title")),
        area: get("area"),
        ...(get("instruction")
          ? { instruction: get("instruction"), reviewed: localDay() }
          : {}),
        ...(get("cost") !== "" ? { cost: Number(get("cost")) } : {}),
        ...(get("area") === "Finance" && get("amount") !== ""
          ? { amount: Number(get("amount")) }
          : {}),
        person: get("person"),
        date: get("date"),
        time: get("time"),
        minutes: +get("minutes"),
        repeat: get("repeat"),
        backup: get("backup"),
        ...(get("alternate") ? { alternate: get("alternate") } : {}),
        state: get("state"),
        urgent: data.has("urgent"),
        ...(get("topic")
          ? {
              topic: get("topic"),
              learn: getPlan().learning
                ? data.has("learn")
                : !!(
                    arr[index]?.learn &&
                    arr[index].title === get("title") &&
                    arr[index].topic === get("topic") &&
                    arr[index].area === get("area")
                  ),
            }
          : {}),
      };
      const person = people(getPlan()).find(
        (p) => normal(p.name) === normal(t.person),
      );
      if (
        person &&
        person.type !== typeFor(t.area) &&
        (!arr[index] ||
          arr[index].area !== t.area ||
          arr[index].person !== t.person)
      )
        return warn(
          "This alias belongs to a " +
            person.type +
            " profile. Change the area or use a different alias.",
        );
      if (arr[index]) {
        const old = arr[index];
        if (t.date === old.date && t.repeat === old.repeat) t.done = old.done;
        if (
          t.state === "Confirmed" &&
          old.state === "Confirmed" &&
          [
            "backup",
            "time",
            "repeat",
            "minutes",
            "date",
            "title",
            "person",
          ].some((k) => t[k] !== old[k]) &&
          !confirm(
            "Has the backup agreed to these changes? Cancel to update their status.",
          )
        )
          return;
        arr[index] = t;
      } else arr.push(t);
      const remaining =
        index === "idea"
          ? staged.filter((x) => x !== staged[Number(form.dataset.idea)])
          : [];
      await store({ ...read(), tasks: arr });
      if (remaining.length && getPlan()) {
        capture();
        $("#capture textarea").value = remaining.map((x) => x.title).join("\n");
        warn("Saved. Choose Suggest tasks to review the remaining lines.");
      }
    }
  }
  async function action(go, arg) {
    const now = localDay(),
      list = tasks();
    switch (go) {
      case "today":
      case "all":
        return daily(go);
      case "capture":
        return capture();
      case "fill":
        $("#capture textarea").value =
          "Walk the dog daily at 7am\nTeam meeting tomorrow at 10am";
        return;
      case "idea":
        editor("idea", staged[arg]);
        $("#task").dataset.idea = arg;
        return;
      case "bill":
      case "area":
        editor(
          "new",
          undefined,
          go === "bill" ? "Household bills" : "",
          go === "bill" ? "Finance" : arg,
        );
        if (go === "area") {
          const area = $("#task").elements.area;
          area.value = arg;
          area.onchange();
        }
        if (go === "bill") {
          $("#task").elements.repeat.value = "Monthly";
          $("#task").elements.time.value = "09:00";
        }
        return;
      case "task":
        if (range === "profile") range = "today";
        return editor(arg);
      case "trip":
        return holiday();
      case "stress":
        return holiday(
          {
            from: now,
            to: plus(now, 6),
            delay: 0,
            away: [
              read().trip?.away || "",
              analyse(list, now, plus(now, 6), read().trip || "").load[0]?.name,
            ]
              .filter(Boolean)
              .join(", "),
          },
          true,
        );
      case "tomorrow":
        return holiday({
          from: plus(now, 1),
          to: plus(now, 1),
          delay: 0,
          away: "",
        });
      case "month":
        return holiday({ from: now, to: plus(now, 29), delay: 0, away: "" });
      case "tick": {
        const tasks = structuredClone(list);
        tasks[arg].done = tasks[arg].done === now ? "" : now;
        return store({ ...read(), tasks });
      }
      case "delete":
        if (confirm("Remove the whole task, including all future occurrences?"))
          return store({
            ...read(),
            tasks: list.filter((_, i) => i !== Number(arg)),
          });
        return;
      case "fallback":
      case "request": {
        const t = list[arg];
        return popup(
          "Draft for review",
          `<p>Edit before sharing. Confirm dates and use an approved channel. This app sends nothing.</p><textarea rows="6" aria-label="Request text">${e("Hi" + (go === "fallback" ? " " + t.alternate : t.backup && t.state !== "Declined" ? " " + t.backup : "") + ", could you help with " + t.area.toLowerCase() + " at " + t.time + " for " + t.minutes + " minutes? Schedule: " + t.repeat + " from " + t.date + ". Please let me know which dates you can cover.")}</textarea>${sendOptions()}`,
        );
      }
      case "copy":
        await navigator.clipboard.writeText($("dialog textarea").value);
        warn("Copied. Share only with the intended recipient.");
        return;
      case "remind": {
        const time = getPlan().check?.time || "08:00";
        const [h, m] = time.split(":").map(Number);
        const start = Date.parse(plus(now, 1)) / 60000 + h * 60 + m;
        const link = document.createElement("a");
        link.href = URL.createObjectURL(
          new Blob([calendar([{ start, end: start + 5 }], true)], {
            type: "text/calendar",
          }),
        );
        link.download = "IfTomorrow-morning.ics";
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 30000);
        warn(
          "Import once into your calendar for a " +
            time +
            " daily review from tomorrow. Check alerts after import. Delete the series there to stop it.",
        );
        return;
      }
      case "calendar": {
        const link = document.createElement("a");
        link.href = URL.createObjectURL(
          new Blob([calendar(tripResult)], { type: "text/calendar" }),
        );
        link.download = "IfTomorrow-review.ics";
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 30000);
        return;
      }
    }
  }
  function link(kind, name, area) {
    if (kind === "add") {
      range = "profile";
      return editor("new", null, name, area);
    }
    const now = localDay();
    return holiday({ from: now, to: plus(now, 6), delay: 0, away: name }, true);
  }
  return { daily, action, submit, stop, question, link };
}
