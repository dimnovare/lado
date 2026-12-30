// What is still unknown or looks wrong in a load, and the best answer the company's own earlier loads can offer.

import type { FieldKey, LoadValues } from "./fields";
import { FIELD_KEYS } from "./fields";
import type { Lack } from "./cards";
import { countryOfPlace } from "./places";
import { NEEDS, registersFor, ROUTE, routeKnown, type Register } from "./registers";

/** More than one truck carries. The value stays, but a person has to say that it is right. */
export const HEAVY_KG = 40_000;

/** The weight of the waste is not the full truck less the empty one. Scales round, so a small difference is none. */
export const byScales = (l: LoadValues) => (l.gross !== null && l.tare !== null && l.gross > l.tare ? l.gross - l.tare : null);
const SCALES_KG = 20;

export type Question = { field: FieldKey; why: "missing" | "heavy" | "scales" };

/** registers: only those the company uses. */
export function questionsFor(l: LoadValues, confirmed: string[] = [], registers: Register[] = registersFor(l)): Question[] {
  const need = new Set<FieldKey>([...ROUTE, "wasteCode", "kg"]);
  if (routeKnown(l)) for (const r of registers) for (const f of NEEDS[r]) need.add(f);
  const out: Question[] = FIELD_KEYS.filter((f) => need.has(f) && l[f] === null).map((field) => ({ field, why: "missing" }));
  const net = byScales(l);
  if (l.kg !== null && !confirmed.includes("kg")) {
    if (net !== null && Math.abs(net - l.kg) > SCALES_KG) out.push({ field: "kg", why: "scales" });
    else if (l.kg > HEAVY_KG) out.push({ field: "kg", why: "heavy" });
  }
  // The route first: it decides what else is asked.
  return out.sort((a, b) => Number(ROUTE.includes(b.field)) - Number(ROUTE.includes(a.field)));
}

export const missingFor = (r: Register, l: LoadValues, confirmed: string[] = []) => {
  const open = questionsFor(l, confirmed, [r]).map((q) => q.field);
  return NEEDS[r].filter((f) => open.includes(f));
};

export type Reason = { key: "same" | "town" | "digit" | "scales"; by?: FieldKey[]; n?: number; of?: number };
export type Suggestion = { value: string | number; reason: Reason };

/** Which earlier loads resemble this one, the closest likeness first. */
const LIKE: Partial<Record<FieldKey, FieldKey[][]>> = {
  wasteCode: [["material", "sender"], ["material"], ["sender", "receiver"], ["fromPlace", "toPlace"]],
  material: [["wasteCode", "sender"], ["wasteCode"], ["sender", "receiver"]],
  sender: [["fromPlace"]], fromPlace: [["sender"]], receiver: [["toPlace"]], toPlace: [["receiver"]],
  fromCountry: [["fromPlace"], ["sender"]], toCountry: [["toPlace"], ["receiver"]],
  carrier: [["truck"], ["fromPlace", "toPlace"]], truck: [["carrier", "fromPlace", "toPlace"], ["fromPlace", "toPlace"]], trailer: [["truck"]],
};
const same = (a: unknown, b: unknown) => a !== null && String(a).toLowerCase() === String(b).toLowerCase();

/** history: the company's other loads, newest first. An answer needs at least two earlier loads that agree. */
export function suggest(q: Question, l: LoadValues, history: LoadValues[]): Suggestion | null {
  if (q.why === "scales") return { value: byScales(l)!, reason: { key: "scales" } };
  if (q.why === "heavy") {
    const less = Math.round(l.kg! / 10);
    return less > 500 && less <= HEAVY_KG ? { value: less, reason: { key: "digit" } } : null;
  }
  if (q.field === "fromCountry" || q.field === "toCountry") {
    const c = countryOfPlace(q.field === "fromCountry" ? l.fromPlace : l.toPlace);
    if (c) return { value: c, reason: { key: "town" } };
  }
  for (const by of LIKE[q.field] ?? []) {
    if (by.some((f) => l[f] === null)) continue;
    const seen = history.filter((h) => h[q.field] !== null && by.every((f) => same(l[f], h[f]))).slice(0, 10);
    const count = new Map<string | number, number>();
    for (const h of seen) count.set(h[q.field]!, (count.get(h[q.field]!) ?? 0) + 1);
    const top = [...count].sort((a, b) => b[1] - a[1])[0];
    if (top && top[1] >= 2 && top[1] / seen.length >= 0.6) return { value: top[0], reason: { key: "same", by, n: top[1], of: seen.length } };
  }
  return null;
}

/** Where a load stands. none: no register needs it. */
export type Step = "waits" | "ready" | "sent" | "none";
/** A load with everything that decides where it stands. lacks: companies a register knows too little about. */
export type Standing = LoadValues & { confirmed: string[]; records: Partial<Record<Register, string>>; registers: Register[]; lacks: Partial<Record<Register, Lack[]>>; planned?: boolean };
/** A load that is only planned has nothing to answer yet. */
export const openIn = (l: Standing) => l.planned ? [] : questionsFor(l, l.confirmed, l.registers);

export function stepFor(r: Register, l: Standing): Exclude<Step, "none"> {
  return l.records[r] ? "sent" : missingFor(r, l, l.confirmed).length || l.lacks[r]?.length ? "waits" : "ready";
}

export function stepOf(l: Standing): Step {
  if (l.planned) return "none";
  if (openIn(l).length) return "waits";
  const steps = l.registers.map((r) => stepFor(r, l));
  return !steps.length ? "none" : steps.includes("waits") ? "waits" : steps.every((s) => s === "sent") ? "sent" : "ready";
}
