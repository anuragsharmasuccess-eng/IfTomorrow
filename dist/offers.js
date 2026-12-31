import { areas, analyse, localDay, plus, normal } from "./planner.js";
const time = (s) =>
  typeof s === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
export function offer(raw) {
  const { name, area, start, end, when } = raw || {};
  if (
    typeof name !== "string" ||
    !name.trim() ||
    name.length > 40 ||
    /[,\n\r]/.test(name) ||
    !areas.includes(area) ||
    !time(start) ||
    !time(end) ||
    start >= end ||
    !["Daily", "Weekdays", "Weekends"].includes(when)
  )
    throw Error("Check name, area and hours.");
  return { name: name.trim(), area, start, end, when };
}
export function offers(xs) {
  if (!Array.isArray(xs) || xs.length > 50) throw Error("Limit of 50 offers.");
  return xs.map((x) => ({ ...offer(x), trusted: x.trusted === true }));
}
export function matches(plan, i, days = 0) {
  const tasks = plan.planner.tasks,
    t = tasks[i],
    from = plus(localDay(), days ? 1 : 0);
  return (plan.offers || [])
    .map((o, j) => {
      if (
        !o.trusted ||
        o.area !== t.area ||
        normal(o.name) === normal(t.backup) ||
        normal(o.name) === normal(t.person)
      )
        return null;
      const next = tasks.map((a, k) =>
        k === i ? { ...a, backup: o.name, state: "Confirmed" } : a,
      );
      const rows = analyse(
        next,
        from,
        plus(from, (days || 7) - 1),
        plan.planner.trip || "",
      ).list.filter((x) => x.i === i);
      const available = rows.filter((x) => {
        const weekend = [0, 6].includes(
          new Date(x.day + "T12:00Z").getUTCDay(),
        );
        const minutes = (v) => +v.slice(0, 2) * 60 + +v.slice(-2);
        return (
          !x.reason &&
          o.start <= x.time &&
          minutes(x.time) + x.minutes <= minutes(o.end) &&
          (o.when === "Daily" || (o.when === "Weekends") === weekend)
        );
      });
      return available.length
        ? { o, j, count: available.length, total: rows.length }
        : null;
    })
    .filter(Boolean)
    .sort((a, b) => b.count - a.count);
}
