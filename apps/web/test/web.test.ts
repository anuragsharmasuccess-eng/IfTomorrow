/**
 * Front-end logic tests.
 *
 * Deliberately no DOM: the parts worth testing are pure. Components are
 * exercised through a server render, which catches a broken tree without
 * pulling in a browser environment.
 */

import assert from "node:assert/strict";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";

import { deriveKey, seal, type Plan, type Planner } from "@iftomorrow/core";
import { conflictsOn, occursOn, uncoveredOn } from "../src/lib/conflicts.js";
import { readEnvelope, writeEnvelope, STORAGE_KEY, type KeyValueStore } from "../src/lib/storage.js";
import { SyncClient, SyncConflict, type Fetcher } from "../src/lib/sync.js";
import { HandoverBuilder } from "../src/components/HandoverBuilder.js";
import { NewPlanForm } from "../src/components/NewPlanForm.js";
import { PlanEditor } from "../src/components/PlanEditor.js";
import { PlannerEditor } from "../src/components/PlannerEditor.js";
import { RoutineForm } from "../src/components/RoutineForm.js";
import { PlanView } from "../src/components/PlanView.js";

const PASSPHRASE = "correct horse battery staple";

function memoryStore(initial: Record<string, string> = {}): KeyValueStore {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => void map.set(key, value),
    removeItem: (key) => void map.delete(key),
  };
}

/** The scenario from the demo: Jo is promised to two things at once. */
function clashingPlanner(): Planner {
  return {
    tasks: [
      {
        title: "Breakfast, two plates",
        area: "Family",
        person: "Maya",
        backup: "Jo",
        state: "Confirmed",
        date: "2026-12-01",
        time: "08:00",
        repeat: "Daily",
        minutes: 30,
        urgent: true,
        done: "",
      },
      {
        title: "Walk Milo",
        area: "Pets",
        person: "Milo",
        backup: "Jo",
        state: "Confirmed",
        date: "2026-12-01",
        time: "08:15",
        repeat: "Daily",
        minutes: 30,
        urgent: false,
        done: "",
      },
    ],
    trip: null,
  };
}

describe("conflict detection", () => {
  it("finds the overlapping morning and measures it", () => {
    const conflicts = conflictsOn(clashingPlanner(), "2026-12-15");
    assert.equal(conflicts.length, 1);
    assert.equal(conflicts[0]!.alias, "jo");
    assert.equal(conflicts[0]!.overlap, 15);
    assert.equal(conflicts[0]!.critical, true);
  });

  it("treats intervals as half-open, so touching routines do not clash", () => {
    const planner = clashingPlanner();
    planner.tasks[1]!.time = "08:30";
    assert.deepEqual(conflictsOn(planner, "2026-12-15"), []);
  });

  it("does not count a second contact as cover", () => {
    const planner = clashingPlanner();
    planner.tasks[1]!.backup = "Ellis";
    planner.tasks[1]!.alternate = "Jo";
    assert.deepEqual(conflictsOn(planner, "2026-12-15"), []);
  });

  it("ignores routines with nobody committed", () => {
    const planner = clashingPlanner();
    for (const task of planner.tasks) {
      task.backup = "";
      task.state = "Unassigned";
    }
    assert.deepEqual(conflictsOn(planner, "2026-12-15"), []);
    assert.equal(uncoveredOn(planner, "2026-12-15").length, 2);
  });

  it("applies repeat rules", () => {
    const [task] = clashingPlanner().tasks;
    const weekly = { ...task!, repeat: "Weekly" as const, date: "2026-12-01" };
    assert.equal(occursOn(weekly, "2026-12-08"), true);
    assert.equal(occursOn(weekly, "2026-12-09"), false);

    const weekdays = { ...task!, repeat: "Weekdays" as const };
    assert.equal(occursOn(weekdays, "2026-12-05"), false, "Saturday");
    assert.equal(occursOn(weekdays, "2026-12-07"), true, "Monday");

    const once = { ...task!, repeat: "Once" as const };
    assert.equal(occursOn(once, "2026-12-01"), true);
    assert.equal(occursOn(once, "2026-12-02"), false);
  });

  it("never reports an occurrence before the routine starts", () => {
    const [task] = clashingPlanner().tasks;
    assert.equal(occursOn(task!, "2026-11-30"), false);
  });

  it("carries an overnight routine into the following day", () => {
    const planner = clashingPlanner();
    planner.tasks = [
      { ...planner.tasks[0]!, title: "Settle for the night", time: "23:45", minutes: 60 },
      { ...planner.tasks[1]!, title: "Early medication", time: "00:15", minutes: 15 },
    ];
    const conflicts = conflictsOn(planner, "2026-12-15");
    assert.equal(conflicts.length, 1, "the 23:45 routine still occupies 00:15");
  });
});

describe("browser storage", () => {
  it("reads the key the released app writes", async () => {
    const sealed = await seal(
      { name: "Maya", author: "Jo", kind: "plan", notes: {} },
      await deriveKey(PASSPHRASE),
    );
    const store = memoryStore({ [STORAGE_KEY]: sealed });
    assert.equal(readEnvelope(store), sealed);
  });

  it("ignores anything that is not a sealed envelope", () => {
    assert.equal(readEnvelope(memoryStore({ [STORAGE_KEY]: "{}" })), null);
    assert.equal(readEnvelope(memoryStore({ [STORAGE_KEY]: "not json" })), null);
    assert.equal(readEnvelope(memoryStore()), null);
  });

  it("refuses to store plaintext", () => {
    const store = memoryStore();
    assert.throws(
      () => writeEnvelope(store, JSON.stringify({ name: "Maya", notes: {} }), null),
      /not a sealed envelope/,
    );
    assert.equal(store.getItem(STORAGE_KEY), null);
  });

  it("refuses to overwrite a plan another tab changed", async () => {
    const sealed = await seal(
      { name: "Maya", author: "Jo", kind: "plan", notes: {} },
      await deriveKey(PASSPHRASE),
    );
    const store = memoryStore({ [STORAGE_KEY]: sealed });
    assert.throws(() => writeEnvelope(store, sealed, null), /another tab/);
  });
});

describe("sync client", () => {
  const envelope = {
    format: "IfTomorrow-1",
    salt: Buffer.alloc(16).toString("base64"),
    iv: Buffer.alloc(12).toString("base64"),
    data: Buffer.alloc(32).toString("base64"),
  };

  interface Call {
    url: string;
    init: RequestInit;
  }

  /** Records what the client sent, so the tests can assert on the wire format. */
  function recorder(status: number, body: unknown): { calls: Call[]; fetcher: Fetcher } {
    const calls: Call[] = [];
    const fetcher: Fetcher = async (input, init) => {
      calls.push({ url: String(input), init: init ?? {} });
      return new Response(JSON.stringify(body), {
        status,
        headers: { "content-type": "application/json" },
      });
    };
    return { calls, fetcher };
  }

  function headersOf(call: Call): Record<string, string> {
    return (call.init.headers ?? {}) as Record<string, string>;
  }

  it("uploads ciphertext and nothing else", async () => {
    const { calls, fetcher } = recorder(201, {
      vaultId: "a".repeat(32),
      accessKey: "b".repeat(64),
      version: 1,
    });
    const client = new SyncClient({ baseUrl: "https://sync.example", fetcher });
    await client.createVault(JSON.stringify(envelope));

    assert.equal(calls.length, 1);
    const sent: unknown = JSON.parse(String(calls[0]!.init.body));
    assert.deepEqual(Object.keys(sent as object).sort(), ["data", "format", "iv", "salt"]);
  });

  it("refuses to upload anything that is not sealed", async () => {
    const { calls, fetcher } = recorder(201, {});
    const client = new SyncClient({ baseUrl: "https://sync.example", fetcher });
    await expect(client.createVault(JSON.stringify({ name: "Maya" }))).rejects.toThrow(
      /not a sealed envelope/,
    );
    assert.equal(calls.length, 0, "nothing should reach the network");
  });

  it("sends the access key as a bearer token, never in the URL", async () => {
    const { calls, fetcher } = recorder(200, { version: 3, envelope });
    const client = new SyncClient({ baseUrl: "https://sync.example", fetcher });
    await client.pull({ vaultId: "a".repeat(32), accessKey: "b".repeat(64) });

    assert.equal(calls[0]!.url.includes("b".repeat(64)), false);
    assert.match(headersOf(calls[0]!).authorization!, /^Bearer b{64}$/);
  });

  it("sends If-Match on a write", async () => {
    const { calls, fetcher } = recorder(200, { version: 4 });
    const client = new SyncClient({ baseUrl: "https://sync.example", fetcher });
    const version = await client.push(
      { vaultId: "a".repeat(32), accessKey: "b".repeat(64), version: 3 },
      JSON.stringify(envelope),
    );
    assert.equal(version, 4);
    assert.equal(headersOf(calls[0]!)["if-match"], "3");
  });

  it("surfaces a conflict with the current version rather than overwriting", async () => {
    const { fetcher } = recorder(409, { error: "version_conflict", currentVersion: 9 });
    const client = new SyncClient({ baseUrl: "https://sync.example", fetcher });
    await expect(
      client.push(
        { vaultId: "a".repeat(32), accessKey: "b".repeat(64), version: 3 },
        JSON.stringify(envelope),
      ),
    ).rejects.toBeInstanceOf(SyncConflict);
  });
});

describe("plan view", () => {
  const plan: Plan = {
    name: "Maya",
    author: "Jo",
    kind: "plan",
    notes: { voice: { text: "I point to what I want.", date: "2026-11-02" } },
    planner: clashingPlanner(),
    circle: [{ name: "Milo", type: "Pet", notes: { food: { text: "Half a scoop.", date: "2026-11-02" } } }],
  };

  it("renders the plan, its circle and the conflict", () => {
    const markup = renderToStaticMarkup(createElement(PlanView, { plan, today: "2026-12-15" }));
    assert.match(markup, /Maya/);
    assert.match(markup, /Milo/);
    assert.match(markup, /I point to what I want\./);
    assert.match(markup, /promised to two things at once/);
    assert.match(markup, /overlap by 15 minutes/);
  });

  it("reports answers as a count, never as a readiness score", () => {
    const markup = renderToStaticMarkup(createElement(PlanView, { plan, today: "2026-12-15" }));
    assert.match(markup, /1 of 12 answers/);
    assert.doesNotMatch(markup, /%|ready|score/i);
  });

  it("shows only the topics a profile type can hold", () => {
    const markup = renderToStaticMarkup(createElement(PlanView, { plan, today: "2026-12-15" }));
    // "Getting to know me" is a Person topic; a Pet profile must not show it.
    assert.equal(markup.split("Getting to know me").length - 1, 1);
  });
});

describe("handover builder", () => {
  const plan: Plan = {
    name: "Maya",
    author: "Jo",
    kind: "plan",
    notes: {
      voice: { text: "I point to what I want.", date: "2026-11-02" },
      safety: { text: "Key safe code is 4821.", date: "2026-11-02" },
    },
    planner: clashingPlanner(),
    card: { first: "Jo 07700 900123", second: "", review: "2027-06-01" },
    circle: [
      {
        name: "Milo",
        type: "Pet",
        notes: { food: { text: "Half a scoop.", date: "2026-11-02" } },
      },
    ],
  };

  function render(): string {
    return renderToStaticMarkup(
      createElement(HandoverBuilder, { plan, onExport: () => undefined }),
    );
  }

  it("offers every profile, including one known only from a routine", () => {
    const markup = render();
    assert.match(markup, /Maya/);
    assert.match(markup, /Milo/);
  });

  it("starts with nothing ticked", () => {
    assert.equal(render().includes('checked=""'), false);
  });

  it("does not reveal note text or the wallet card before anything is selected", () => {
    const markup = render();
    assert.equal(markup.includes("Key safe code is 4821"), false);
    assert.equal(markup.includes("07700 900123"), false);
  });

  it("says plainly that a handover cannot be withdrawn", () => {
    assert.match(render(), /cannot be withdrawn/);
  });

  it("requires an explicit confirmation before exporting", () => {
    assert.match(render(), /permission to make this copy/);
  });
});

describe("plan editor", () => {
  const plan: Plan = {
    name: "Maya",
    author: "Jo",
    kind: "plan",
    notes: { voice: { text: "I point to what I want.", date: "2026-11-02" } },
    circle: [{ name: "Milo", type: "Pet", notes: {} }],
  };

  function render(): string {
    return renderToStaticMarkup(
      createElement(PlanEditor, { plan, onEdit: () => undefined }),
    );
  }

  it("lists the questions for the selected profile", () => {
    const markup = render();
    assert.match(markup, /Getting to know me/);
    assert.match(markup, /On arrival/);
  });

  it("shows an existing answer with the date it was written", () => {
    assert.match(render(), /I point to what I want\.[\s\S]*written 2026-11-02/);
  });

  it("marks unanswered questions plainly rather than scoring them", () => {
    const markup = render();
    assert.match(markup, /Not answered yet/);
    assert.match(markup, /1 of 12 questions answered/);
    assert.doesNotMatch(markup, /%|complete|ready/i);
  });

  it("says a blank answer is better than a guess", () => {
    assert.match(render(), /blank answer is better than a guess/);
  });

  it("warns against recording credentials and medical directions", () => {
    assert.match(render(), /passwords, door codes, account numbers and medical directions/);
  });
});

describe("new plan form", () => {
  function render(): string {
    return renderToStaticMarkup(createElement(NewPlanForm, { onCreated: () => undefined }));
  }

  it("states that the passphrase cannot be reset, before it is chosen", () => {
    assert.match(render(), /no way to reset this passphrase/);
  });

  it("asks who the plan is about and who is writing it", () => {
    const markup = render();
    assert.match(markup, /Who is this plan about\?/);
    assert.match(markup, /Who is writing it\?/);
  });

  it("starts disabled, so nothing is written by accident", () => {
    assert.match(render(), /disabled=""/);
  });
});

describe("planner editor", () => {
  const plan: Plan = {
    name: "Maya",
    author: "Jo",
    kind: "plan",
    notes: {},
    planner: {
      tasks: [
        { ...clashingPlanner().tasks[0]!, state: "Confirmed", backup: "Jo" },
        { ...clashingPlanner().tasks[1]!, state: "Asked", backup: "Ellis", urgent: true },
        { ...clashingPlanner().tasks[1]!, title: "Evening call", backup: "", state: "Unassigned" },
      ],
      trip: null,
    },
  };

  function render(): string {
    return renderToStaticMarkup(
      createElement(PlannerEditor, { plan, onEdit: () => undefined }),
    );
  }

  it("counts routines and how many have nobody confirmed", () => {
    assert.match(render(), /3 routines, 2 with nobody confirmed/);
  });

  it("shows cover status as the stored word, not a symbol", () => {
    const markup = render();
    assert.match(markup, /Confirmed/);
    assert.match(markup, /Asked/);
    assert.match(markup, /Nobody asked yet/);
  });

  it("distinguishes asked from confirmed", () => {
    // Flattening these into one tick is how a morning looks covered when
    // nobody has replied.
    const markup = render();
    assert.notEqual(markup.indexOf("Asked"), markup.indexOf("Confirmed"));
  });

  it("flags a high-priority routine in words", () => {
    assert.match(render(), /high priority/);
  });

  it("says plainly that nothing watches the check-in", () => {
    assert.match(render(), /Nothing watches this/);
    assert.match(render(), /no alert, no message and no escalation/);
  });

  it("explains that the delay does not change what anyone was asked to cover", () => {
    assert.match(render(), /does not change what anyone has been asked to cover/);
  });
});

describe("routine form", () => {
  function render(): string {
    return renderToStaticMarkup(
      createElement(RoutineForm, {
        submitLabel: "Add this routine",
        onSubmit: () => undefined,
        onCancel: () => undefined,
      }),
    );
  }

  it("starts unassigned, so nothing reads as covered before anyone agrees", () => {
    const markup = render();
    assert.match(markup, /Have they agreed\?/);
    assert.match(markup, /disabled=""/);
  });

  it("says only Confirmed counts as covered", () => {
    assert.match(render(), /Only <strong>Confirmed<\/strong> counts as covered/);
  });

  it("warns that an optimistic duration hides a real conflict", () => {
    assert.match(render(), /optimistic[\s\S]*hides a real conflict/);
  });

  it("says a second contact is never counted as cover", () => {
    assert.match(render(), /Never counted as cover/);
  });
});
