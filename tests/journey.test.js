import { test, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";
import { setTimeout as pause } from "node:timers/promises";
import { openPlan } from "../dist/core.js";

// Exercise public controls against the production modules. Simulate only
// browser primitives missing from jsdom and capture downloaded files in memory.
const dom = new JSDOM(readFileSync("dist/index.html", "utf8"), {
  url: "https://example.test/",
  pretendToBeVisual: true,
});
const { window } = dom;
const { document } = window;
Object.assign(globalThis, {
  window,
  document,
  localStorage: window.localStorage,
  FormData: window.FormData,
  confirm: () => true,
});
window.scrollTo = () => {};
const find = (s) => document.querySelector(s);
const button = (id) => find('[data-go="' + id + '"]').click();
const submit = (id) => find("#" + id + " [type=submit]").click();
const fill = (name, v) => {
  find('[name="' + name + '"]').value = v;
};
const dialog = find("dialog");
dialog.showModal = () => (dialog.open = true);
dialog.close = () => (dialog.open = false);
let download;
window.HTMLAnchorElement.prototype.click = function () {
  download = fetch(this.href).then((r) => r.text());
};
const original = globalThis.setTimeout;
globalThis.setTimeout = (fn, ms, ...args) => original(fn, ms, ...args).unref();
const until = async (fn) => {
  for (let i = 0; i < 200; i++) {
    if (fn()) return;
    await pause(25);
  }
  assert.fail(
    "Expected state missing: " + document.body.textContent.slice(-420),
  );
};
const pass = "demo passphrase for tests";
const check = () => find("dialog input[type=checkbox]").click();
const paired = () => {
  fill("password", pass);
  fill("check", pass);
  check();
};
await import("../dist/app.js");
after(() => {
  dom.window.close();
  globalThis.setTimeout = original;
});

test("one main action for new visitors with demos kept separate", () => {
  assert.equal(document.querySelectorAll("main .primary").length, 1);
  assert.equal(find("main .primary").textContent, "Start my resilience plan");
  assert.equal(find("#sample"), null);
  assert.ok(find('[data-go="walk:0"]'));
});
test("rehearse a gap, edit a demo answer and leave no saved guide", async () => {
  button("walk:0");
  button("demo");
  button("person:0");
  await pause(10);
  button("practice");
  button("run:3");
  button("reveal");
  assert.match(find("main").textContent, /No answer supplied/);
  button("gap");
  for (let i = 0; i < 3; i++) {
    button("reveal");
    button("clear");
  }
  assert.match(find("main").textContent, /Talk through these gaps/);
  button("edit:evening");
  fill("answer", "Read a story");
  submit("edit");
  await until(() => find('[data-go="ask"]') && !find("#edit"));
  await pause(5);
  button("ask");
  button("query:Bedtime");
  assert.match(find("article").textContent, /Read a story/);
  button("lock");
  assert.equal(localStorage.length, 0);
});
test("create, save, lock, reject wrong passphrase, reopen, share selectively, erase", async () => {
  button("create");
  assert.equal(find("#new").dataset.stage, "0");
  assert.equal(
    document.querySelectorAll("#new fieldset:not([hidden])").length,
    1,
  );
  fill("name", "River");
  fill("author", "Jo");
  submit("new");
  await pause(10);
  fill("routine", "School collection");
  button("previous");
  assert.equal(find('[name="name"]').value, "River");
  submit("new");
  await pause(10);
  assert.equal(find('[name="routine"]').value, "School collection");
  submit("new");
  await pause(10);
  paired();
  assert.equal(localStorage.length, 0);
  submit("new");
  await until(() => find(".firstWin"));
  assert.match(find(".firstWin").textContent, /School collection/);
  assert.ok(!find(".tabs"));
  await until(() => find('[data-go="guide"]') || find('[data-go="person:0"]'));
  if (find('[data-go="guide"]')) button("guide");
  else button("person:0");
  await pause(10);
  for (const [key, value] of [
    ["voice", "<img src=x> Offer two choices"],
    ["morning", "Yellow bowl"],
  ]) {
    button("edit:" + key);
    fill("answer", value);
    submit("edit");
    await until(() => !find("#edit"));
  }
  assert.ok(!localStorage.getItem("iftomorrow:1").includes("River"));
  button("lock");
  assert.ok(!document.body.textContent.includes("River"));
  assert.equal(find("main .primary").textContent, "Open my plan");
  button("unlock");
  fill("password", "incorrect password");
  submit("unlock");
  await until(() =>
    find("[role=alert]")?.textContent.includes("Could not unlock"),
  );
  fill("password", pass);
  submit("unlock");
  await until(() => find('[data-go="guide"]') || find('[data-go="person:0"]'));
  if (find('[data-go="guide"]')) button("guide");
  else button("person:0");
  await pause(10);
  button("backup");
  paired();
  submit("send");
  await until(() => download && !dialog.open);
  const backup = await download;
  download = null;
  button("share");
  button("preset:0");
  assert.equal(document.querySelectorAll("#select input:checked").length, 1);
  submit("select");
  await until(() => find(".printable"));
  await pause(5);
  assert.ok(!find(".printable img"));
  assert.ok(!find(".printable").textContent.includes("Yellow bowl"));
  button("encrypt");
  paired();
  submit("send");
  await until(() => download && !dialog.open);
  const raw = await download;
  const { plan } = await openPlan(raw, pass);
  assert.equal(plan.kind, "handover");
  assert.deepEqual(Object.keys(plan.notes), ["voice"]);
  button("guide");
  button("erase");
  fill("confirm", "ERASE");
  submit("erase");
  await until(() => localStorage.length === 0);
  await pause(10);
  // Model a file picker without writing a sensitive fixture to disk.
  async function readFile(action, contents) {
    button(action);
    const Form = globalThis.FormData;
    globalThis.FormData = class extends Form {
      get(k) {
        return k === "file"
          ? { size: contents.length, text: async () => contents }
          : super.get(k);
      }
    };
    fill("password", pass);
    find("input[type=file]").required = false; // Simulated selection above
    submit(action);
    globalThis.FormData = Form;
  }
  await readFile("file", raw);
  await until(() => find('[data-go="guide"]') || find('[data-go="person:0"]'));
  if (find('[data-go="guide"]')) button("guide");
  else button("person:0");
  await pause(10);
  assert.equal(localStorage.length, 0);
  assert.ok(!find('[data-go="edit:morning"]'));
  assert.ok(!find('[data-go="share"]'));
  button("lock");
  await readFile("restore", raw);
  await until(() => find("[role=alert]")?.textContent.includes("handover"));
  assert.equal(localStorage.length, 0);
  button("close");
  await readFile("restore", backup);
  await until(() => find('[data-go="guide"]') || find('[data-go="person:0"]'));
  if (find('[data-go="guide"]')) button("guide");
  else button("person:0");
  await pause(10);
  assert.equal(localStorage.length, 1);
  button("edit:morning");
  assert.equal(find("textarea").value, "Yellow bowl");
  button("guide");
  button("share");
  Object.defineProperty(document, "hidden", {
    configurable: true,
    value: true,
  });
  document.dispatchEvent(new window.Event("visibilitychange"));
  delete document.hidden;
  assert.ok(find('[data-go="unlock"]'));
  assert.ok(!find("#select"));
});
test("daily demo, simulate another unavailable person, edit backup and close gaps", async () => {
  const act = async (id) => {
    button(id);
    await pause(10);
  };
  await act("walk:0");
  await act("demo");
  assert.match(find("main").textContent, /Bookings overlap/);
  await act("tick:0");
  assert.match(find(".list").textContent, /Undo/);
  await act("tick:0");
  await act("trip");
  assert.ok(find(".gain"));
  fill("away", "Jo");
  submit("holiday");
  await pause(20);
  assert.match(find("main").textContent, /Away/);
  await act("task:0");
  fill("backup", "Robin");
  submit("task");
  await pause(20);
  assert.ok(!dialog.open);
  await act("today");
  await act("all");
  assert.match(find(".list").textContent, /Robin/);
  await act("lock");
});

test("circle, private pet profile, learning controls, contact card and handover", async () => {
  const act = async (id) => {
    button(id);
    await pause(15);
  };
  await act("walk:0");
  await act("demo");
  await act("circle");
  await act("person:1");
  assert.match(find("main").textContent, /Milo/);
  assert.doesNotMatch(find("main").textContent, /yellow bowl/);
  await act("share");
  find("[name=routine]").click();
  submit("select");
  await pause(10);
  assert.match(find(".printable").textContent, /Walk Milo/);
  assert.doesNotMatch(find(".printable").textContent, /Breakfast with Maya/);
  await act("insights");
  assert.match(find("main").textContent, /Learning from 4/);
  fill("text", "Collect groceries");
  submit("probe");
  await pause(10);
  assert.match(find("#explain").textContent, /approved example/);
  await act("unlearn:0");
  assert.match(find("main").textContent, /Learning from 3/);
  await act("learn");
  assert.match(find("main").textContent, /learning is off/);
  await act("now");
  await act("fallback:0");
  assert.match(find("dialog textarea").value, /Sam/);
  await act("close");
  await act("card");
  fill("first", "Jo, fictional contact");
  check();
  submit("wallet");
  await until(() => find(".wallet"));
  assert.match(find(".wallet").textContent, /fictional contact/);
  assert.doesNotMatch(find(".wallet").textContent, /Breakfast/);
  await act("lock");
});
test("a second profile can save its own care note", async () => {
  const act = async (id) => {
    button(id);
    await pause(10);
  };
  await act("walk:0");
  await act("demo");
  await act("newperson");
  fill("alias", "Robin");
  check();
  submit("addProfile");
  await until(() => !dialog.open);
  await act("edit:voice");
  fill("answer", "I point to my choice");
  submit("edit");
  await pause(15);
  await act("edit:voice");
  assert.equal(find("textarea").value, "I point to my choice");
  await act("circle");
  await act("person:0");
  await act("edit:voice");
  assert.ok(!find("textarea").value.includes("my choice"));
  await act("lock");
});

test("homepage scenario, finance edit and regenerated legacy and holiday drafts", async () => {
  const act = async (id) => {
    button(id);
    await pause(12);
  };
  await act("walk:0");
  await act("lesson:2-0");
  await act("lesson:2-3");
  await act("explore:2");
  assert.match(find("main").textContent, /independent verification/);
  await act("finance");
  await act("bill");
  fill("title", "Water service");
  fill("amount", "37.05");
  fill("instruction", "Check paper notice");
  submit("task");
  await until(() => !dialog.open);
  assert.match(find("main").textContent, /Water service/);
  await act("brief:finance");
  assert.match(find("main").textContent, /Check paper notice/);
  await act("trip");
  await act("brief:trip");
  assert.match(find("main").textContent, /handover drafts/);
  await act("lock");
  await act("how");
  await act("sample:7");
  await act("sample:7y");
  await act("tour:7y");
  assert.match(find("main").textContent, /7 days/);
  await act("lock");
});
test("guided demo, area filter, private offer review and agreement", async () => {
  const act = async (code) => {
    button(code);
    await pause(10);
  };
  await act("walk:0");
  assert.equal(document.querySelectorAll(".storytour .route").length, 3);
  await act("lesson:0-0");
  await act("lesson:0-1");
  await act("lesson:0-2");
  await act("lesson:0-3");
  assert.match(find("main").textContent, /14 more commitments/);
  await act("explore:0");
  assert.equal(document.querySelectorAll(".measure").length, 6);
  await act("view:0-Pets");
  assert.match(find("#supportMap").textContent, /Ellis/);
  await act("lock");
  await act("walk:0");
  await act("demo");
  await act("view:0-Pets");
  await act("match:1");
  assert.ok(find('[data-go="acceptoffer:1-0"]'));
  await act("importoffer");
  fill(
    "code",
    JSON.stringify({
      area: "Pets",
      name: "Leslie",
      start: "06:00",
      end: "11:00",
      when: "Daily",
      trusted: true,
    }),
  );
  submit("importoffer");
  await until(() => !dialog.open);
  await pause(20);
  assert.ok(!find('[data-go="acceptoffer:1-4"]'));
  await act("trust:4");
  await act("acceptoffer:1-4");
  await act("view:0-Pets");
  assert.match(find("#supportMap").textContent, /Leslie/);
  assert.equal(find(".mapstats div:last-child b").textContent, "0");
  await act("lock");
});

test("three guided stories preserve decisions and isolate recipient previews", async () => {
  const act = async (code) => {
    button(code);
    await pause(15);
  };
  await act("walk:0");
  await act("lesson:0-0");
  await act("lesson:0-2");
  await act("option:0-2-0");
  await act("lesson:0-3");
  assert.match(find("main").textContent, /request is still pending/);
  await act("walk:0");
  await act("lesson:1-0");
  await act("lesson:1-1");
  await act("option:1-1-0");
  assert.match(find(".lessonbody").textContent, /Jo stays home/);
  await act("option:1-1-1");
  await act("lesson:1-2");
  await act("lesson:1-3");
  await act("explore:1");
  assert.equal(find('[name="away"]').value, "Jo");
  await act("walk:0");
  await act("lesson:2-0");
  await act("lesson:2-1");
  await act("lesson:2-2");
  assert.match(find("blockquote").textContent, /Speak to me/);
  await act("option:2-2-1");
  assert.match(find("blockquote").textContent, /deputy/);
  await act("option:2-2-2");
  assert.match(find("blockquote").textContent, /renewal/);
  assert.doesNotMatch(find(".lessonbody").textContent, /deputy|Speak to me/);
  await act("lesson:2-3");
  await act("walk:0");
  assert.match(find("main").textContent, /3 of 3 explored/);
  await act("lock");
});

test("invitation preview, supporter form and alert centre expose no private data in the initial invitation", async () => {
  const before = JSON.stringify(localStorage);
  const act = async (id) => {
    button(id);
    await pause(15);
  };
  await act("walk:0");
  await act("demo");
  await act("alerts");
  assert.ok(find('[data-go="gapCalendar"]'));
  await act("community");
  await act("inviteSupport");
  assert.doesNotMatch(
    find("dialog textarea").value,
    /Maya|Milo|insurance|08:00/,
  );
  await act("replyForm");
  assert.ok(find("#give"));
  await act("close");
  await act("lock");
  window.location.hash = "#support";
  await until(() => find("#give"));
  fill("name", "Morgan");
  submit("give");
  await until(() => find("dialog textarea[readonly]"));
  assert.equal(JSON.parse(find("dialog textarea").value).name, "Morgan");
  assert.equal(JSON.stringify(localStorage), before);
  await act("close");
});
