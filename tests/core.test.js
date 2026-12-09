import test from "node:test";
import assert from "node:assert/strict";
import {
  blank,
  migrate,
  logsFor,
  status,
  daysSince,
  resolveReaction,
  removeLog,
  blocked,
  suggestions,
  validBackup,
  today,
  escape,
  ageMonths,
} from "../js/core.js";
import { PRODUCTS, SERVE } from "../js/data.js";
import { existsSync } from "node:fs";
test("legacy import plus dated entries sorts without null-date crash", () => {
  const s = migrate({
    logs: [
      { pid: "p0", date: null, reaction: "calm" },
      { pid: "p0", date: "2026-12-04", reaction: "calm" },
    ],
  });
  assert.equal(logsFor(s, "p0")[0].date, "2026-12-04");
  assert.equal(s.logs.length, 2);
  assert.ok(validBackup(s));
});
test("refusal is not counted as eaten", () => {
  const s = migrate({ logs: [{ pid: "p0", reaction: "refused" }] });
  assert.equal(status(s, "p0"), "learning");
});
test("resolving a reaction preserves all history", () => {
  const s = migrate({ logs: [{ pid: "p0", symptoms: ["rash"] }] });
  const r = resolveReaction(s, "p0");
  assert.equal(r.logs.length, 1);
  assert.deepEqual(r.logs[0].symptoms, ["rash"]);
  assert.notEqual(status(r, "p0"), "reaction");
});
test("deletion removes only selected record", () => {
  const s = migrate({ logs: [{ pid: "p0" }, { pid: "p0" }] });
  assert.equal(removeLog(s, s.logs[0].id).logs.length, 1);
});
test("dates use local calendar, not UTC truncation", () => {
  assert.equal(today(new Date(2026, 11, 5, 0, 15)), "2026-12-05");
  assert.equal(
    daysSince(
      migrate({ logs: [{ pid: "p0", date: "2026-12-04" }] }),
      "p0",
      new Date(2026, 11, 5, 0, 15),
    ),
    1,
  );
});
test("multi-ingredient reaction blocks related allergen group", () => {
  const s = blank();
  s.logs = [{ id: "one", pids: ["a"], symptoms: ["rash"], date: null }];
  const ps = [
    { id: "a", alg: "milk" },
    { id: "b", allergens: ["milk", "egg"] },
  ];
  assert.ok(blocked(s, ps[1], ps));
});
test("personalized suggestions respect readiness and exclusions", () => {
  const s = blank();
  assert.deepEqual(suggestions(s, PRODUCTS), []);
  s.child.birth = "2020-01-01";
  s.settings.ready = true;
  s.settings.excluded = ["milk", "egg", "fish"];
  const picks = suggestions(s, PRODUCTS);
  assert.ok(picks.length);
  assert.ok(picks.every((p) => !["milk", "egg", "fish"].includes(p.alg)));
});
test("invalid backup is rejected", () => {
  assert.equal(validBackup({ version: 2, logs: "bad" }), false);
});
test("HTML injection is escaped", () =>
  assert.equal(
    escape('<img src=x onerror="x">'),
    "&lt;img src=x onerror=&quot;x&quot;&gt;",
  ));
test("age before birthday month is not overestimated", () =>
  assert.equal(ageMonths("2026-03-20", new Date(2026, 11, 5)), 8));
test("legacy product identifiers remain stable", () => {
  assert.equal(PRODUCTS[0].id, "p0");
  assert.equal(PRODUCTS[0].name, "Брокколи");
  assert.equal(new Set(PRODUCTS.map((p) => p.id)).size, PRODUCTS.length);
});
test("every referenced product image exists", () => {
  for (const x of Object.values(SERVE))
    if (x.img)
      assert.ok(existsSync(new URL("../" + x.img, import.meta.url)), x.img);
});

import { SERVING_GUIDES, selectServingStage } from "../js/serving.js";
test("pilot preserves age stages with independently reviewed detail text", () => {
  const g = SERVING_GUIDES.p0;
  assert.deepEqual(
    g.stages.map((s) => s.minMonths),
    [6, 9, 12],
  );
  assert.ok(g.stages.every((s) => s.details.length && s.summary && s.warning));
  assert.equal(g.stages[0].recommendationStatus, "limited-to-soft-preparation");
  assert.equal(g.blockedVariants[0].status, "blocked-source-conflict");
});
test("age selects a stage without inventing age boundaries", () => {
  const g = SERVING_GUIDES.p0;
  assert.equal(selectServingStage(g, null).id, "6-plus");
  assert.equal(selectServingStage(g, 8).id, "6-plus");
  assert.equal(selectServingStage(g, 10).id, "9-plus");
  assert.equal(selectServingStage(g, 18).id, "12-plus");
});
test("pilot image is local and panels have unique indices", () => {
  const g = SERVING_GUIDES.p0;
  assert.ok(existsSync(new URL("../" + g.image, import.meta.url)));
  assert.deepEqual(
    g.stages.map((s) => s.panel),
    [0, 1, 2],
  );
});
