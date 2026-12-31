import { analyse, localDay, plus, calendar } from "./planner.js";
import { escapeHTML as e } from "./core.js";
const btn = (go, text, style = "outline") =>
  `<button type="button" data-go="${go}" class="${style}">${text}</button>`;

export function invitation(url) {
  const page = new URL(url);
  const publicSite =
    page.protocol === "https:" &&
    !page.hostname.endsWith(".chatgpt.site") &&
    !["localhost", "127.0.0.1"].includes(page.hostname);
  const link = publicSite ? page.origin + page.pathname + "#support" : "";
  const text =
    "Would you be comfortable being a backup contact for me? This is an invitation to talk, not a request to take on a specific responsibility. Please reply privately with when you might be available, or say no. No explanation is needed.";
  return {
    text: link
      ? text +
        "\n\nOptional: prepare a reply here and send it back to me. " +
        link
      : text,
    link,
  };
}
export function sendOptions() {
  return `<div class="row">${typeof navigator !== "undefined" && navigator.share ? btn("nativeShare", "Share…", "primary") : ""}${btn("emailDraft", "Open email draft")}${btn("safeCopy", "Copy text")}</div><small>Check the recipient and contents in your chosen app. IfTomorrow cannot see delivery or replies. Your message may remain in that app or on the clipboard.</small>`;
}
export function compose(url) {
  const { text, link } = invitation(url);
  return `<div class="tag">Private invitation · No access granted</div><p>Choose someone you know. This initial message contains no details from your plan.</p><label>Review the invitation<textarea rows="7" readonly>${e(text)}</textarea></label>${sendOptions()}<h3>When they reply</h3><p>${link ? "The link opens a blank availability form. Import their returned offer in Community." : "This preview has restricted access, so the message asks for a direct reply. With permission, use Add helper to record their availability."} Check who replied and what they agreed to before marking anyone trusted. An offer alone never confirms cover.</p>${btn("replyForm", "Preview supporter form", "quiet")}`;
}
export function alerts(
  plan,
  day = localDay(),
  clock = new Date().toTimeString().slice(0, 5),
) {
  const stats = analyse(
    plan.planner?.tasks || [],
    day,
    plus(day, 6),
    plan.planner?.trip || "",
  );
  const due = !!(
    plan.check &&
    plan.check.last !== day &&
    clock >= plan.check.time
  );
  const unique = [...new Set(stats.priority.map((x) => x.i))].map((i) =>
    stats.priority.find((t) => t.i === i),
  );
  return { due, stats, unique, count: unique.length + Number(due) };
}
export function alertPage(plan) {
  const { stats, unique, due } = alerts(plan);
  const reasons = {
    Asked: "Waiting for a reply",
    Overlap: "Helper double-booked",
    Away: "Helper away",
    Unassigned: "No agreed helper",
    Declined: "Helper declined",
  };
  return `<section class="review"><div class="tag">Alerts · Next seven days including today</div><h2>What needs attention?</h2>
 <p>${stats.gaps.filter((x) => x.urgent).length} critical gaps across ${stats.gaps.length} uncovered commitments. Repeats are grouped by task. The badge counts tasks and overdue check-ins.</p>
 ${due ? `<div class="signal warning"><strong>Today’s check-in is overdue</strong>${btn("checkin", "Check in")}</div>` : ""}
 ${unique.map((t) => `<div class="issue"><div><b>${t.urgent ? "Critical · " : ""}${e(t.title)}</b><br>${reasons[t.reason]} · ${stats.gaps.filter((x) => x.i === t.i).length} uncovered<br><small>First gap · ${t.day} at ${t.time}</small></div><div>${btn("task:" + t.i, "Review")}${btn("match:" + t.i, "Find help", "quiet")}</div></div>`).join("") || "<p>No gaps in the recorded schedule.</p>"}
 <div class="offer"><h3>Reminders outside the app</h3><p>Download and import a calendar file. Daily review starts tomorrow at ${plan.check?.time || "08:00"}. Gap reminders request an alert 30 minutes before each future gap. They include times and a generic title only.</p>
 <div class="row">${btn("remind", "Daily review (.ics)", "primary")}${stats.gaps.length ? btn("gapCalendar", "Gap reminders (.ics)") : ""}${btn("checkin", "Set check-in time", "quiet")}</div>
 <small>Verify alerts in your calendar. Imports are snapshots. Remove earlier entries when plans change. IfTomorrow checks alerts when you open this screen. No background monitoring, automatic messages or emergency escalation.</small></div>${btn("today", "Dashboard")}${btn("community", "Community")}</section>`;
}
export function futureGaps(plan, now = new Date()) {
  const day = localDay(now),
    start = Date.parse(day) / 60000 + now.getHours() * 60 + now.getMinutes();
  const gaps = alerts(plan, day).stats.gaps.filter((x) => x.start > start + 30);
  return gaps.length ? calendar(gaps) : null;
}
