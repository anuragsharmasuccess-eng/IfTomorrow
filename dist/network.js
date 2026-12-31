import { areas, analyse, localDay, plus, normal } from "./planner.js";
import { escapeHTML as e } from "./core.js";
import { readiness } from "./resilience.js";
import { people } from "./ontology.js";

const b = (action, label, style = "outline") =>
  `<button type="button" data-go="${action}" class="${style}">${label}</button>`;
const uniq = (xs) => [...new Set(xs)];
const labels = [
  "Critical responsibility coverage",
  "Backup availability",
  "Emergency contact readiness",
  "Essential knowledge availability",
  "Continuity rehearsal results",
  "Information freshness",
];
const example = [70, 60, 90, 50, 60, 80];
const details = [
  "priority commitments covered",
  "commitments with agreed, conflict-free cover",
  "contact slots filled",
  "essential notes present",
  "profiles rehearsed clearly in 90 days",
  "notes updated in 90 days",
];
export function breakdown(plan) {
  const r = readiness(plan);
  const bars = r.rows
    .map(([, w, v, n, action], i) => {
      const pct = n ? Math.round((v * 100) / n) : null;
      return b(
        action,
        `<span><b>${labels[i]}</b><small>${w}% weight</small><strong>${n ? pct + "%" : "—"}</strong></span><progress max="100" value="${pct || 0}"></progress><small>${n ? v + " of " + n + " " + details[i] : "No data in this period"}</small>`,
        "measure",
      );
    })
    .join("");
  return `<section id="scorecard" class="scores"><div class="scoreintro"><div class="dial"><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="51" fill="none" stroke="#dfece7" stroke-width="10"/><circle cx="60" cy="60" r="51" fill="none" stroke="#157668" stroke-width="10" pathLength="100" stroke-dasharray="${r.score} 100" stroke-linecap="round" transform="rotate(-90 60 60)"/></svg><b>${r.score}<small>/100</small></b></div><div><h3>Personal resilience</h3><p>Next 7 days including today. Choose a measure to improve it.</p><strong class="hot">${r.urgent} critical gaps</strong></div></div><div class="measures">${bars}</div></section>
 <details class="calc"><summary>How the score works · 68/100 example</summary><p>Multiply each percentage by its weight and add the results. The live index uses unrounded fractions and redistributes weights when data is missing. Contact and availability measures use your records. This experimental planning index cannot predict safety.</p><table><caption>Illustrative values only</caption><thead><tr><th>Measure</th><th>Weight</th><th>Score</th><th>Points</th></tr></thead><tbody>${r.rows.map(([, w], i) => `<tr><td>${labels[i]}</td><td>${w}%</td><td>${example[i]}</td><td>${(w * example[i]) / 100}</td></tr>`).join("")}<tr><th>Total</th><th>100%</th><td></td><th>68</th></tr></tbody></table></details>`;
}
export function windowStats(plan, days = 0) {
  const start = plus(localDay(), days ? 1 : 0);
  return analyse(
    plan.planner?.tasks || [],
    start,
    plus(start, (days || 7) - 1),
    plan.planner?.trip || "",
  );
}
const reason = {
  Overlap: "double-booked",
  Declined: "declined",
  Asked: "awaiting reply",
  Unassigned: "no helper",
  Away: "away",
};
const status = (t) => (!t.reason ? "Covered" : t.urgent ? "Critical" : "Gap");
function lane(rows, key) {
  const map = new Map();
  for (const t of rows) {
    const [id, title] = key(t);
    if (!map.has(id)) map.set(id, { title, rows: [], id });
    map.get(id).rows.push(t);
  }
  return [...map.values()]
    .map((x) => ({
      ...x,
      gaps: x.rows.filter((t) => t.reason).length,
      critical: x.rows.filter((t) => t.reason && t.urgent).length,
    }))
    .sort(
      (a, b) =>
        b.critical - a.critical ||
        b.gaps - a.gaps ||
        b.rows.length - a.rows.length,
    );
}
function diagram(list, interactive) {
  const left = lane(list, (t) => [t.area, t.area]),
    right = lane(list, (t) => [t.who, t.backup || "No helper"]);
  const rows = Math.max(left.length, right.length, 2);
  const h = Math.min(rows, 7) * 66;
  const node = (x, i, count, isRight) => {
    const y = ((i + 0.5) * h) / count;
    const color = x.critical ? "#a83c24" : x.gaps ? "#8a5708" : "#176557";
    const pos = isRight ? 540 : 0;
    const title = x.title.length > 19 ? x.title.slice(0, 17) + "…" : x.title;
    const names = uniq(
      x.rows.map((t) => (isRight ? t.area : t.person || "Unlinked")),
    );
    const second =
      names.slice(0, 2).join(", ") +
      (names.length > 2 ? " +" + (names.length - 2) : "");
    const line = isRight
      ? `M 430 ${h / 2} C 475 ${h / 2},485 ${y},540 ${y}`
      : `M 210 ${y} C 260 ${y},275 ${h / 2},320 ${h / 2}`;
    return `<g><title>${e(x.title)} · ${e(names.join(", "))}</title><path d="${line}" fill="none" stroke="${color}" opacity=".52" stroke-width="${1 + Math.min(8, Math.sqrt(x.rows.length) * 2)}" ${x.gaps ? 'stroke-dasharray="6 4"' : ""}/><rect x="${pos}" y="${y - 30}" width="210" height="60" rx="11" fill="${x.critical ? "#ffede7" : x.gaps ? "#fff1d6" : "#e6f3ed"}"/><text x="${pos + 11}" y="${y - 12}" font-weight="700" font-size="15">${e(title)}</text><text x="${pos + 11}" y="${y + 5}" font-size="14">${e(second.length > 26 ? second.slice(0, 24) + "…" : second)}</text><text x="${pos + 11}" y="${y + 22}" font-size="13" fill="${color}" font-weight="650">${x.rows.length} total · ${x.gaps} gaps · ${x.critical} critical</text></g>`;
  };
  const visible = right.slice(0, 7);
  if (right.length > 7) {
    const more = right.slice(6);
    visible.splice(6, 1, {
      title: more.length + " more groups",
      rows: more.flatMap((x) => x.rows),
      gaps: more.reduce((a, x) => a + x.gaps, 0),
      critical: more.reduce((a, x) => a + x.critical, 0),
    });
  }
  const chartH = Math.min(7, rows) * 66;
  return `<div class="mapscroll" tabindex="0"><svg role="img" aria-label="Responsibilities depend on you and connect to proposed or confirmed helpers. Dashed lines contain gaps. See the list below for details." viewBox="0 -32 750 ${chartH + 38}"><g font-size="15" font-weight="700" fill="#34575b"><text x="0" y="-10">Who depends on you</text><text x="540" y="-10">Your support system</text></g><g fill="#19364a">${left.map((x, i) => node(x, i, left.length, false)).join("")}${visible.map((x, i) => node(x, i, visible.length, true)).join("")}<circle cx="375" cy="${h / 2}" r="58" fill="#153d47"/><text x="375" y="${h / 2 - 4}" text-anchor="middle" font-size="23" fill="white" font-weight="700">You</text><text x="375" y="${h / 2 + 17}" text-anchor="middle" font-size="14" fill="white">${list.length} total</text></g></svg></div><small>Thicker lines mean more commitments. Dashed lines show gaps. Each side summarises the same commitments. ${interactive ? "Select an area to trace its helpers." : ""}</small>`;
}
export function overview(plan, days = 0, filter = "All", mini = false) {
  const s = windowStats(plan, days),
    list = s.list.filter((x) => filter === "All" || x.area === filter);
  const gaps = list.filter((t) => t.reason),
    critical = gaps.filter((t) => t.urgent);
  const persons = people(plan).filter(
    (p) =>
      p.type === "Person" &&
      list.some((t) => normal(p.name) === normal(t.person)),
  );
  const helpers = uniq(list.filter((t) => !t.reason).map((t) => t.who));
  const covered = list.filter((t) => !t.reason);
  const mainHelper = lane(covered, (t) => [t.who, t.backup]).sort(
    (a, b) => b.rows.length - a.rows.length,
  )[0];
  const dependency = mainHelper
    ? `<div class="concentration"><b>What if ${e(mainHelper.title)} is unavailable?</b><p>${mainHelper.rows.length} of ${covered.length} covered commitments (${Math.round((100 * mainHelper.rows.length) / covered.length)}%) would lose their agreed helper. ${mainHelper.rows.filter((t) => t.urgent).length} are critical.</p></div>`
    : "";
  const top = critical[0] || gaps[0];
  const line = top
    ? `<strong>${critical.length ? "Critical" : "Gap"} · ${e(top.title)}</strong><span>${top.day} at ${top.time} · ${e(top.backup)} ${reason[top.reason]}</span>`
    : "<strong>" +
      (list.length ? "No gaps in recorded cover" : "No scheduled commitments") +
      "</strong>";
  const controls = mini
    ? ""
    : `<div class="rangebar">${[
        [0, "From today"],
        [1, "Tomorrow"],
        [7, "7 days"],
        [30, "30 days"],
      ]
        .map(([n, label]) =>
          b("view:" + n + "-" + filter, label, days === n ? "here" : "quiet"),
        )
        .join("")}</div>`;
  return `<section class="overview"><div class="maptop"><div><div class="tag">What if I’m unavailable?</div><h2>${days === 1 ? "Tomorrow" : days ? "Next " + days + " days" : "Your support map"}</h2><small>${days ? "Starting tomorrow" : "Next 7 days including today"} · ${filter === "All" ? "All areas" : filter} · Repeats count separately</small></div>${controls}</div>
 ${mini ? "" : '<div class="maplinks"><a href="#daily">Daily brief</a></div>'}<div class="mapstats">${[
   [persons.length, "People relying on you"],
   [list.length, "Commitments"],
   [helpers.length, "Confirmed helpers"],
   [gaps.length, "Gaps"],
   [critical.length, "Critical gaps"],
 ]
   .map(([v, label]) => `<div><b>${v}</b>${label}</div>`)
   .join("")}</div>
 <div class="signal ${top ? "warning" : ""}"><div>${line}</div>${!mini ? (top ? b("match:" + top.i, "Find support", "primary") : b("circle", "Review guides")) : ""}</div>
 ${mini ? "" : `<div class="filters">${["All", ...areas].map((x) => b("view:" + days + "-" + x, x, x === filter ? "here" : "quiet")).join("")}</div>`}
 ${list.length ? diagram(list, !mini) : "<p>Add a responsibility to see how it connects to your support system.</p>"}
 ${
   mini
     ? ""
     : `${dependency}<details class="calc" ${filter !== "All" ? "open" : ""}><summary>Trace individual responsibilities · ${uniq(list.map((t) => t.i)).length}</summary>${lane(
         list,
         (t) => [t.i, t.title],
       )
         .map((x) => {
           const t = x.rows.find((t) => t.reason) || x.rows[0];
           return `<div class="issue"><div><b>${e(t.person || t.area)} · ${e(t.title)}</b><br>${e(t.backup || "Unassigned")} · ${status(t)} · ${x.gaps} of ${x.rows.length} uncovered${t.alternate ? " · Second contact " + e(t.alternate) : ""}</div><div>${b("task:" + t.i, "Edit")}${x.gaps ? b("match:" + t.i, "Find support", "quiet") : ""}</div></div>`;
         })
         .join(
           "",
         )}</details><div class="row">${b("community", "My support community", "primary")}${b("sim:" + (days || 7), "Compare absences")}${b("task:new", "Add responsibility", "quiet")}</div>`
 }
 </section>`;
}
import { matches } from "./offers.js";
export function community(plan, i, days) {
  const tasks = plan.planner?.tasks || [],
    s = windowStats(plan, days);
  const ids = uniq(s.priority.map((t) => t.i));
  const selected = ids.includes(i) ? i : ids[0];
  const t = tasks[selected],
    list = plan.offers || [];
  const hits = t ? matches(plan, selected, days) : [];
  return `<section class="walk"><div class="tag">Private community · ${days || 7} day window from ${days ? "tomorrow" : "today"}</div><h2>Who could help?</h2><p>Exchange offers with people you know. You decide who to trust. IfTomorrow checks times against your plan only. It cannot verify identity, suitability or live availability.</p>
 <div class="row">${b("inviteSupport", "Invite a supporter", "primary")}${b("offer", "Add helper")}${b("importoffer", "Import an offer")}${b("give", "Offer my help")}</div>
 ${
   t
     ? `<label>Choose a gap<select id="gapList">${ids.map((id) => `<option value="${id}" ${id === selected ? "selected" : ""}>${e(tasks[id].title)} · ${tasks[id].time}</option>`).join("")}</select></label><div class="offer"><div class="tag">${t.area} · ${t.repeat} · ${t.minutes} minutes</div><h3>${e(t.title)}</h3><p>Current arrangement · ${e(t.backup || "No backup")} · ${reason[s.priority.find((x) => x.i === selected).reason]}</p>
 ${hits.map(({ o, j, count, total }) => `<div class="issue"><div><strong>${e(o.name)}</strong> · ${count} of ${total} times fit<br>${o.when} · ${o.start}–${o.end}</div><div>${b("invite:" + selected + "-" + j, "Draft request")}${count === total ? b("acceptoffer:" + selected + "-" + j, "Record agreement", "primary") : "Partial availability only"}</div></div>`).join("") || "<p>No matching trusted offers. Invite someone for this area or check another gap.</p>"}${b("task:" + selected, "Review task", "quiet")}</div>`
     : "<p>No open gaps in this window.</p>"
 }
 <h3>Support directory · ${list.length} offers</h3><p>Only people you mark as trusted appear in matches. Removing an offer leaves existing task agreements in place. Review those separately.</p>
 ${list.map((o, j) => `<div class="issue"><div><b>${e(o.name)} · ${o.area}</b><br>${o.when} · ${o.start}–${o.end}<br>${o.trusted ? "Trusted by you" : "Pending your review"}</div><div>${b("trust:" + j, o.trusted ? "Remove trust" : "Review trust")}${b("dropoffer:" + j, "Remove", "quiet")}</div></div>`).join("")}${b("today", "Return to dashboard")}</section>`;
}
export function offerForm(give) {
  return `<form id="${give ? "give" : "offer"}"><p>${give ? "Create a plain-text offer to share privately. Only the five fields below will be copied." : "Use an agreed alias and hours. Add another offer for a different area."}</p>
 <label>Alias<input required name="name" maxlength="40"></label><label>Area<select name="area">${areas.map((x) => "<option>" + x + "</option>").join("")}</select></label><label>Availability<select name="when"><option>Daily</option><option>Weekdays</option><option>Weekends</option></select></label><div class="pair"><label>From<input required type="time" name="start" value="08:00"></label><label>Until<input required type="time" name="end" value="18:00"></label></div><small>Use the plan owner’s local time. Leave out addresses, phone numbers and private details.</small><button type="submit" class="primary">${give ? "Prepare offer" : "Add for review"}</button></form>`;
}
