// Where a truck is, what a deal leaves, and what lies in a yard. All of it follows from loads and papers; nobody sets a status.

import { partyKey } from "./cards";
import type { LoadValues } from "./fields";
import { times } from "./money";
import { plain } from "./places";

export const PLACES = ["needs", "found", "road", "paper"] as const;
export type Place = (typeof PLACES)[number];
/** What one full truck carries when nobody has said it, in kilograms. */
export const FULL = 22_000;
/** Older loads are history, not work. */
const OLD = 45, DAY = 86_400_000;
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);

/** null: nothing to do with its truck any more. signed: a transport note lies at the load. */
export function placeOf(l: Pick<LoadValues, "date" | "truck"> & { planned: boolean; arrived: string | null }, signed: boolean, today: string): Place | null {
  if (l.planned) return l.truck ? "found" : "needs";
  if (signed || !l.date || daysBetween(l.date, today) > OLD) return null;
  // A truck within these countries needs no more than three days, also when nobody has said that it is there.
  return l.arrived || daysBetween(l.date, today) > 3 ? "paper" : "road";
}

/** A change in one of these undoes the yes to a deal. */
export const NEEDS_YES = ["seller", "buyer", "buy", "sell", "haul", "material", "kg"] as const;
export type DealPrices = { buy: number | null; sell: number | null; haul: number | null };
/** What is left for us of a tonne, in ten-thousandths of a euro rounded to a cent, for a truck of so many kilograms. null: a price is missing. */
export const leftPerTonne = (d: DealPrices, kg = FULL) => (d.sell === null || d.buy === null ? null : Math.round((d.sell - d.buy - ((d.haul ?? 0) * 1000) / kg) / 100) * 100);
/** What is left of a whole load, in cents. */
export const leftOfLoad = (d: DealPrices, kg: number | null) => (d.sell === null || d.buy === null || kg === null ? null : times(kg, d.sell) - times(kg, d.buy) - Math.round((d.haul ?? 0) / 100));

export type YardLoad = Pick<LoadValues, "sender" | "receiver" | "fromPlace" | "toPlace" | "wasteCode" | "kg" | "date"> & { there?: number | null };
export type YardMove = { wasteCode: string; kg: number };
export type Pile = { code: string; material: string | null; kg: number; limit: number | null; trucks: number | null; came: number; left: number };
/** What lies in a yard: loads that came less loads that left, and what a count or sorting changed. */
export function pilesOf(yard: { place: string; limits: Record<string, number> }, us: string, loads: (YardLoad & { material: string | null })[], moves: YardMove[], usual = FULL): Pile[] {
  const here = plain(yard.place), own = partyKey(us), by = new Map<string, Pile>();
  const at = (code: string) => { const c = code.replace(/\D/g, ""), p = by.get(c) ?? { code: c, material: null, kg: 0, limit: yard.limits[c] ?? null, trucks: null, came: 0, left: 0 }; by.set(c, p); return p; };
  const ours = (name: string | null) => !name || partyKey(name) === own;
  for (const c of Object.keys(yard.limits)) at(c);
  for (const l of loads) {
    if (!l.wasteCode || !l.kg) continue;
    const comes = !!l.toPlace && plain(l.toPlace) === here && ours(l.receiver), goes = !!l.fromPlace && plain(l.fromPlace) === here && ours(l.sender);
    if (comes === goes) continue;
    const p = at(l.wasteCode), kg = comes ? (l.there ?? l.kg) : l.kg;
    p.kg += comes ? kg : -kg; p.material ??= l.material;
    if (comes) p.came += kg; else p.left += kg;
  }
  for (const m of moves) at(m.wasteCode).kg += m.kg;
  return [...by.values()].map((p) => ({ ...p, trucks: p.limit === null ? null : Math.max(0, Math.floor((p.limit - p.kg) / usual)) })).sort((a, b) => a.code.localeCompare(b.code));
}
/** Full to the limit: not one more truck fits. */
export const isFull = (p: Pile) => p.limit !== null && p.trucks === 0;
