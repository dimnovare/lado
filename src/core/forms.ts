// The papers a load travels with: Annex VII of the EU waste shipment regulation 2024/1157 (form of May 2026) and the international consignment note (CMR).
// LADO fills in what the main table and the company cards know. A person checks and signs.

import { emptyCard, partyKey, type Card, type Cards } from "./cards";
import type { LoadValues } from "./fields";
import { inEu } from "./places";

/** What only the papers want to know. Kept with the load; the next load of the same kind starts with the same answers. */
export const EXTRA_KEYS = ["arranger", "basel", "recovery", "packing", "packages", "container", "transit"] as const;
export type ExtraKey = (typeof EXTRA_KEYS)[number];
export type Extra = Partial<Record<ExtraKey, string>>;
/** The same from load to load. The number of packages and the container are not. */
const LASTING: ExtraKey[] = ["arranger", "basel", "recovery", "packing", "transit"];

export const RECOVERIES = ["R1", "R2", "R3", "R4", "R5", "R6", "R7", "R8", "R9", "R10", "R11", "R12", "R13"];
export const BASEL = ["B3020", "EU3011", "B1010", "B2020", "B3050"];

export function cleanExtra(typed: Partial<Record<string, string>>): Extra {
  const out: Extra = {};
  for (const k of EXTRA_KEYS) { const v = typed[k]?.replace(/\s+/g, " ").trim().slice(0, 120); if (v) out[k] = k === "basel" || k === "recovery" || k === "container" || k === "transit" ? v.toUpperCase() : v; }
  return out;
}

type Old = LoadValues & { id: number; extra: Extra };
/** history: newest first. */
export function extraFor(l: Old, history: Old[], company: string): Extra {
  const last = history.find((h) => h.id !== l.id && h.wasteCode === l.wasteCode && h.receiver === l.receiver && Object.keys(h.extra).length)?.extra ?? {};
  const kept = Object.fromEntries(LASTING.flatMap((k) => (last[k] ? [[k, last[k]]] : [])));
  return Object.keys(l.extra).length ? l.extra : { arranger: company, ...kept };
}

/** Papers for transport across a border. Inside one country neither is used. */
export const crossesBorder = (l: LoadValues) => l.fromCountry !== null && l.toCountry !== null && l.fromCountry !== l.toCountry;
const PLASTIC = ["150102", "191204", "200139", "020104", "070213", "170203", "160119"];
/** hazardous and plastic: this waste may not travel with Annex VII alone. */
export function annexWarning(l: LoadValues): "hazardous" | "plastic" | null {
  if (l.wasteCode?.endsWith("*")) return "hazardous";
  return l.wasteCode && PLASTIC.includes(l.wasteCode) && l.toCountry && !inEu(l.toCountry) ? "plastic" : null;
}

export type Side = { name: string; card: Card; place?: string };
const side = (name: string | null | undefined, cards: Cards, place?: string | null): Side => ({ name: name ?? "", card: (name && cards.get(partyKey(name))) || emptyCard(), ...(place && { place }) });
export const sidesOf = (l: LoadValues, extra: Extra, cards: Cards) => ({
  arranger: side(extra.arranger, cards), sender: side(l.sender, cards, l.fromPlace), receiver: side(l.receiver, cards, l.toPlace), carrier: side(l.carrier, cards),
});

/** 24350 kg is 24,35 t on Annex VII and 24 350 kg on the CMR, never two different numbers. */
export const tonnes = (kg: number | null) => (kg === null ? "" : (kg / 1000).toLocaleString("en-GB", { maximumFractionDigits: 3, useGrouping: false }).replace(".", ","));
