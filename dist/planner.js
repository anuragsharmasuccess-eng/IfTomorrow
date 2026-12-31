export const areas = ["Family", "Pets", "Work", "Home", "Community", "Finance"];
export const repeats = ["Once", "Daily", "Weekdays", "Weekly", "Monthly"];
export const states = ["Unassigned", "Asked", "Confirmed", "Declined"];
export const pad = (n) => String(n).padStart(2, "0");
export function localDay(d = new Date()) {
  return [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join("-");
}
export function plus(day, n) {
  const d = new Date(day + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export function validDay(s) {
  return (
    typeof s === "string" &&
    /^20\d\d-\d\d-\d\d$/.test(s) &&
    Number.isFinite(Date.parse(s)) &&
    plus(s, 0) === s
  );
}
export const normal = (s) => s.trim().toLowerCase().replace(/\s+/g, " ");
export function verifyPlanner(input) {
  if (!input || !Array.isArray(input.tasks) || input.tasks.length > 80)
    throw Error("Limit of 80 responsibilities");
  const str = (s, n) => typeof s === "string" && s.length <= n;
  const tasks = input.tasks.map((t) => {
    const {
      title,
      area,
      person,
      backup,
      state,
      date,
      time,
      repeat,
      minutes,
      urgent,
      done,
    } = t;
    if (
      backup?.includes?.(",") ||
      !str(title, 110) ||
      !title.trim() ||
      !str(person, 40) ||
      !str(backup, 40) ||
      !areas.includes(area) ||
      !states.includes(state) ||
      (!backup.trim() && state !== "Unassigned") ||
      !validDay(date) ||
      !str(time, 5) ||
      !/^([01]\d|2[0-3]):[0-5]\d$/.test(time) ||
      !repeats.includes(repeat) ||
      ![15, 30, 45, 60, 90, 120].includes(minutes) ||
      typeof urgent !== "boolean" ||
      !(done === "" || validDay(done))
    )
      throw Error("Invalid responsibility");
    if (
      t.alternate !== undefined &&
      (!str(t.alternate, 40) ||
        t.alternate.includes(",") ||
        normal(t.alternate) === normal(backup))
    )
      throw Error("Invalid second contact");
    if (
      t.topic !== undefined &&
      (typeof t.topic !== "string" || !t.topic || typeof t.learn !== "boolean")
    )
      throw Error("Invalid learning label");
    const amounts = {};
    if (t.instruction !== undefined) {
      if (!str(t.instruction, 1000) || !validDay(t.reviewed))
        throw Error("Invalid instruction");
      amounts.instruction = t.instruction;
      amounts.reviewed = t.reviewed;
    }
    for (const k of ["amount", "cost"])
      if (t[k] !== undefined) {
        if (
          !Number.isFinite(t[k]) ||
          t[k] < 0 ||
          t[k] > 100000000 ||
          Math.abs(t[k] * 100 - Math.round(t[k] * 100)) > 0.00001 ||
          (k === "amount" && area !== "Finance")
        )
          throw Error("Invalid amount");
        amounts[k] = t[k];
      }
    return {
      ...amounts,
      ...(t.alternate ? { alternate: t.alternate } : {}),
      ...(t.topic ? { topic: t.topic, learn: t.learn } : {}),
      title,
      area,
      person,
      backup,
      state,
      date,
      time,
      repeat,
      minutes,
      urgent,
      done,
    };
  });
  let trip = null;
  if (input.trip) {
    const { from, to, away, delay } = input.trip;
    if (
      !validDay(from) ||
      !validDay(to) ||
      from > to ||
      to > plus(from, 59) ||
      !str(away, 90) ||
      ![0, 1, 2, 3, 7].includes(delay)
    )
      throw Error("Invalid time away");
    trip = { from, to, away, delay };
  }
  return { tasks, trip };
}
export function demoPlanner(now = localDay()) {
  const rows = [
    [
      "Breakfast with Maya",
      "Family",
      "Maya",
      "Jo",
      "Confirmed",
      "08:00",
      "Daily",
      0,
      true,
    ],
    [
      "Walk Milo",
      "Pets",
      "Milo",
      "Jo",
      "Confirmed",
      "08:15",
      "Daily",
      0,
      false,
    ],
    [
      "Cover the operations call",
      "Work",
      "Project team",
      "Alex",
      "Asked",
      "10:00",
      "Weekdays",
      0,
      true,
    ],
    [
      "Collect Mum’s groceries",
      "Family",
      "Mum",
      "",
      "Unassigned",
      "12:00",
      "Weekly",
      0,
      true,
    ],
    [
      "Water the seedlings",
      "Home",
      "Garden",
      "Ellis",
      "Confirmed",
      "17:00",
      "Daily",
      0,
      false,
    ],
    [
      "Reading club drop-off",
      "Community",
      "Library group",
      "Sam",
      "Confirmed",
      "15:30",
      "Weekly",
      1,
      false,
    ],
    [
      "Approve the rota",
      "Work",
      "Shift leads",
      "Alex",
      "Confirmed",
      "11:00",
      "Once",
      2,
      false,
    ],
    [
      "Take Dad to his appointment",
      "Family",
      "Dad",
      "Sam",
      "Declined",
      "09:30",
      "Once",
      3,
      true,
    ],
    [
      "Check in with Nan",
      "Family",
      "Nan",
      "Jo",
      "Confirmed",
      "19:00",
      "Daily",
      0,
      false,
    ],
    [
      "Return the spare keys",
      "Home",
      "Neighbour",
      "",
      "Unassigned",
      "16:00",
      "Once",
      8,
      false,
    ],
  ];
  return {
    tasks: rows.map(
      ([title, area, person, backup, state, time, repeat, n, urgent]) => ({
        title,
        area,
        person,
        backup,
        state,
        time,
        repeat,
        date: plus(now, n),
        urgent,
        minutes: 30,
        done: "",
      }),
    ),
    trip: { from: plus(now, 1), to: plus(now, 7), delay: 2, away: "" },
  };
}
function due(t, d) {
  if (t.date > d || d === t.done) return false;
  const weekday = (s) => new Date(s + "T12:00Z").getUTCDay();
  if (t.repeat === "Monthly")
    return (
      +d.slice(-2) ===
      Math.min(
        +t.date.slice(-2),
        new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7), 0)).getUTCDate(),
      )
    );
  if (t.repeat === "Once") return d === t.date;
  if (t.repeat === "Weekly") return weekday(d) === weekday(t.date);
  if (t.repeat === "Weekdays") return ![0, 6].includes(weekday(d));
  return true;
}
// Enumerate in calendar days. The numeric clock is a wall-clock index, not elapsed travel time.
export function analyse(tasks, from, to, away = "") {
  if (!validDay(from) || !validDay(to) || to < from || to > plus(from, 67))
    throw Error("Date range");
  const active = typeof away === "string" ? null : away;
  const absent = new Set(
      (active ? active.away : away).split(",").map(normal).filter(Boolean),
    ),
    events = [];
  for (let d = plus(from, -1); d <= plus(to, 1); d = plus(d, 1)) {
    tasks.forEach((t, i) => {
      if (!due(t, d)) return;
      const [h, m] = t.time.split(":").map(Number);
      const start = Date.parse(d) / 60000 + h * 60 + m;
      const who = normal(t.backup);
      const reason =
        t.state !== "Confirmed"
          ? t.state
          : absent.has(who) && (!active || (d >= active.from && d <= active.to))
            ? "Away"
            : "";
      events.push({
        ...t,
        i,
        day: d,
        start,
        end: start + t.minutes,
        who,
        reason,
      });
    });
  }
  events.sort((a, b) => a.start - b.start);
  const confirmed = events.filter((x) => !x.reason);
  for (let i = 0; i < confirmed.length; i++) {
    const a = confirmed[i];
    for (
      let j = i + 1;
      j < confirmed.length && confirmed[j].start < a.end;
      j++
    ) {
      const b = confirmed[j];
      if (a.who === b.who) {
        a.reason = "Overlap";
        b.reason = "Overlap";
      }
    }
  }
  const list = events.filter((x) => x.day >= from && x.day <= to);
  const gaps = list.filter((x) => x.reason);
  const covered = list.length - gaps.length;
  const priority = [...gaps].sort(
    (a, b) => Number(b.urgent) - Number(a.urgent) || a.start - b.start,
  );
  const load = new Map();
  for (const x of list.filter((t) => !t.reason)) {
    const item = load.get(x.who) || { name: x.backup, count: 0, minutes: 0 };
    item.count++;
    item.minutes += x.minutes;
    load.set(x.who, item);
  }
  return {
    list,
    gaps,
    covered,
    priority,
    nearby: confirmed,
    load: [...load.values()].sort((a, b) => b.count - a.count),
  };
}

export function draft(line, day = localDay()) {
  const s = line.trim();
  const match = s.match(
    /\b(\d{1,2})(?::([0-5]\d))?\s*(am|pm)\b|\b([01]?\d|2[0-3]):([0-5]\d)\b/i,
  );
  let time = "";
  if (match) {
    let h = Number(match[1] || match[4]);
    if (match[3] && h >= 1 && h <= 12)
      h = (h % 12) + (/pm/i.test(match[3]) ? 12 : 0);
    if (h <= 23) time = pad(h) + ":" + (match[2] || match[5] || "00");
  }
  const explicit = s.match(/\b20\d\d-\d\d-\d\d\b/)?.[0];
  const wd = [
    "sunday",
    "monday",
    "tuesday",
    "wednesday",
    "thursday",
    "friday",
    "saturday",
  ].findIndex((w) => new RegExp("\\b" + w + "s?\\b", "i").test(s));
  const date =
    explicit && validDay(explicit)
      ? explicit
      : /\btomorrow\b/i.test(s)
        ? plus(day, 1)
        : wd >= 0
          ? plus(day, (wd - new Date(day + "T12:00Z").getUTCDay() + 7) % 7)
          : day;
  const repeat = /monthly|every month/i.test(s)
    ? "Monthly"
    : /weekdays?|monday to friday/i.test(s)
      ? "Weekdays"
      : /daily|every (day|morning|night|evening)/i.test(s)
        ? "Daily"
        : (/weekly|every /i.test(s) && wd >= 0) || /weekly/i.test(s)
          ? "Weekly"
          : "Once";
  return {
    title: s.slice(0, 110),
    date,
    time,
    repeat,
    minutes: 30,
    urgent: false,
    person: "",
    state: "Unassigned",
    backup: "",
    done: "",
    area: "Family",
  };
}
export function calendar(events, daily = false) {
  const stamp =
    new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
  const format = (x) =>
    new Date(x * 60000).toISOString().replace(/[-:]/g, "").slice(0, 15);
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//IfTomorrow//Review//EN",
  ];
  for (const t of events)
    lines.push(
      "BEGIN:VEVENT",
      "UID:" + crypto.randomUUID() + "@iftomorrow.local",
      "DTSTAMP:" + stamp,
      "DTSTART:" + format(t.start),
      "DTEND:" + format(t.end),
      "SUMMARY:IfTomorrow - check cover",
      ...(daily ? ["RRULE:FREQ=DAILY"] : []),
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      "DESCRIPTION:Check cover in IfTomorrow",
      daily ? "TRIGGER:PT0M" : "TRIGGER:-PT30M",
      "END:VALARM",
      "END:VEVENT",
    );
  return [...lines, "END:VCALENDAR", ""].join("\r\n");
}

// Counterfactual only. A distinct, available person is a hypothetical resource.
// Re-evaluating the full day catches overlaps that would also be released.
export function leverage(stats) {
  const deltas = [];
  for (const i of new Set(stats.gaps.map((x) => x.i))) {
    const affected = stats.gaps.filter((x) => x.i === i);
    const partners = stats.gaps.filter(
      (x) =>
        x.reason === "Overlap" &&
        x.i !== i &&
        affected.some(
          (y) => x.who === y.who && x.start < y.end && y.start < x.end,
        ) &&
        !stats.nearby.some(
          (y) =>
            x.who === y.who &&
            y.i !== i &&
            x !== y &&
            x.start < y.end &&
            y.start < x.end,
        ),
    );
    const gain = affected.length + partners.length;
    deltas.push({
      i,
      gain,
      priority: [...affected, ...partners].filter((x) => x.urgent).length,
    });
  }
  return deltas.sort((a, b) => b.gain - a.gain || b.priority - a.priority);
}
