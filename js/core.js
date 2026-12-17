import { validProfilePhoto } from './preferences.js';
import { validJourney } from "./journey.js";
import { validPlans } from "./planner.js";
import { validGuidance } from "./guidance.js";
export const uuid = () =>
  globalThis.crypto?.randomUUID?.() ||
  `id-${Date.now()}-${Math.random().toString(36).slice(2)}`;
export const today = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const escape = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
export const ageMonths = (birth, now = new Date()) => {
  if (!birth) return null;
  const b = new Date(birth + "T12:00:00");
  if (!Number.isFinite(+b) || b > now) return null;
  return (
    (now.getFullYear() - b.getFullYear()) * 12 +
    now.getMonth() -
    b.getMonth() -
    (now.getDate() < b.getDate() ? 1 : 0)
  );
};
export const blank = () => ({
  version: 2,
  child: { name: "", birth: "", method: "pieces", avatar: "🍓", photo: "" },
  settings: { theme: "berry", excluded: [], reminder: "", ready: false },
  logs: [],
  custom: [],
  recipes: [],
  plans: [],
  journey: null,
  guidance: null,
  resolved: [],
  onboarded: false,
});
export function migrate(raw = {}) {
  const s = blank();
  s.child = { ...s.child, ...raw.child };
  if(!validProfilePhoto(s.child.photo))s.child.photo="";
  s.settings = { ...s.settings, ...raw.settings };
  s.onboarded = !!raw.onboarded;
  s.custom = Array.isArray(raw.custom) ? raw.custom : [];
  s.recipes = Array.isArray(raw.recipes) ? raw.recipes : [];
  s.plans = validPlans(raw.plans) ? raw.plans : [];
  s.journey = validJourney(raw.journey) ? raw.journey : null;
  s.guidance = validGuidance(raw.guidance) ? raw.guidance : null;
  s.resolved = Array.isArray(raw.resolved) ? raw.resolved : [];
  s.logs = (Array.isArray(raw.logs) ? raw.logs : []).map((l, i) => ({
    ...l,
    id: l.id || `legacy-${i}`,
    pids: Array.isArray(l.pids) ? l.pids : [l.pid].filter(Boolean),
    date: l.date || null,
    time: l.time || "",
    symptoms: Array.isArray(l.symptoms) ? l.symptoms : [],
    note: l.note || "",
    reaction: l.reaction || "calm",
  }));
  return s;
}
export function validBackup(x) {
  const text = (v, n) => typeof v === "string" && v.length <= n;
  const ids = (v) =>
    Array.isArray(v) && v.length <= 1000 && v.every((i) => text(i, 100));
  const date = (v) =>
    v === null ||
    (typeof v === "string" &&
      /^\d{4}-\d{2}-\d{2}$/.test(v) &&
      Number.isFinite(Date.parse(v)));
  try {
    return !!(
      x &&
      x.version === 2 &&
      x.child &&
      text(x.child.name, 100) &&
      text(x.child.birth, 10) &&
      validProfilePhoto(x.child.photo) &&
      (x.plans === undefined || validPlans(x.plans)) &&
      (x.journey === undefined || validJourney(x.journey)) &&
      (x.guidance == null || validGuidance(x.guidance)) &&
      x.settings &&
      ids(x.settings.excluded) &&
      ids(x.resolved) &&
      Array.isArray(x.logs) &&
      x.logs.length <= 50000 &&
      x.logs.every(
        (l) =>
          text(l.id, 100) &&
          ids(l.pids) &&
          (l.offeredPids === undefined || ids(l.offeredPids)) &&
          (l.guided === undefined || typeof l.guided === 'boolean') &&
          (l.guideStep === undefined || (Number.isInteger(l.guideStep) && l.guideStep >= 0 && l.guideStep <= 21)) &&
          (l.guideKind === undefined || ['new','familiar','repeat','dependency','choice','manual'].includes(l.guideKind)) &&
          date(l.date) &&
          ids(l.symptoms) &&
          text(l.note || "", 2000),
      ) &&
      Array.isArray(x.custom) &&
      x.custom.length <= 1000 &&
      x.custom.every(
        (p) =>
          text(p.id, 100) &&
          text(p.name, 100) &&
          [
            "veg",
            "fruit",
            "grain",
            "meat",
            "legume",
            "dairy",
            "nut",
            "spice",
          ].includes(p.cat) &&
          (!p.allergens || ids(p.allergens)),
      ) &&
      Array.isArray(x.recipes) &&
      x.recipes.length <= 1000 &&
      x.recipes.every(
        (r) =>
          text(r.id, 100) &&
          text(r.name, 100) &&
          ids(r.pids) &&
          text(r.steps, 6000) &&
          text(r.amounts || "", 2000) &&
          text(r.photo || "", 2000000),
      )
    );
  } catch {
    return false;
  }
}
export function logsFor(s, id) {
  return s.logs
    .filter((l) => l.pids.includes(id))
    .sort(
      (a, b) =>
        (b.date || "").localeCompare(a.date || "") ||
        (b.time || "").localeCompare(a.time || ""),
    );
}
export function reacted(s, id) {
  return (
    !s.resolved.includes(id) && logsFor(s, id).some((l) => l.symptoms.length)
  );
}
export const tasted = log => !["refused", "explored"].includes(log.reaction);
export function status(s, id) {
  const ls = logsFor(s, id);
  return reacted(s, id)
    ? "reaction"
    : !ls.length
      ? "new"
      : ls.some(tasted)
        ? "tried"
        : "learning";
}
export function daysSince(s, id, now = new Date()) {
  const l = logsFor(s, id).find((l) => l.date && l.date <= today(now) && tasted(l));
  if (!l) return null;
  return Math.floor(
    (Date.parse(today(now) + "T12:00:00Z") -
      Date.parse(l.date + "T12:00:00Z")) /
      86400000,
  );
}
export const allergens = (p) =>
  Array.isArray(p.allergens) ? p.allergens : p.alg ? [p.alg] : [];
export function blocked(s, p, products) {
  const badGroups = new Set(
    products.filter((q) => reacted(s, q.id)).flatMap(allergens),
  );
  return (
    reacted(s, p.id) ||
    allergens(p).some(
      (a) => badGroups.has(a) || s.settings.excluded.includes(a),
    )
  );
}
export function suggestions(s, products) {
  const age = ageMonths(s.child.birth);
  if (!s.settings.ready || age === null || age < 6) return [];
  const counts = Object.fromEntries(
    Object.keys({
      veg: 0,
      fruit: 0,
      grain: 0,
      meat: 0,
      legume: 0,
      dairy: 0,
      nut: 0,
      spice: 0,
    }).map((k) => [
      k,
      products.filter((p) => p.cat === k && status(s, p.id) === "tried").length,
    ]),
  );
  const eligible = products
    .filter(
      (p) =>
        status(s, p.id) === "new" &&
        !blocked(s, p, products) &&
        (!p.restricted || age >= 12) &&
        p.cat !== "spice",
    )
    .sort(
      (a, b) =>
        (counts[a.cat] || 0) - (counts[b.cat] || 0) ||
        a.name.localeCompare(b.name, "ru"),
    );
  const selected = [],
    seen = new Set();
  for (const p of eligible) {
    if (!seen.has(p.cat)) {
      selected.push(p);
      seen.add(p.cat);
    }
  }
  return selected
    .concat(eligible.filter((p) => !selected.includes(p)))
    .slice(0, 6);
}
export function repeats(s, products) {
  return products
    .filter((p) => !blocked(s, p, products) && status(s, p.id) === "tried")
    .map((p) => ({ p, days: daysSince(s, p.id) }))
    .filter((x) => x.days === null || x.days >= (allergens(x.p).length ? 3 : 7))
    .sort((a, b) => (b.days ?? 999) - (a.days ?? 999));
}
export function removeLog(s, id) {
  return { ...s, logs: s.logs.filter((l) => l.id !== id),
    plans: (s.plans || []).map(p => p.logId === id ? { ...p, status: "planned", logId: "" } : p) };
}
export function resolveReaction(s, id) {
  return { ...s, resolved: [...new Set([...s.resolved, id])] };
}
