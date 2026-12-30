// What LADO costs. Everything about prices stands here and nowhere else.

import type { Part } from "./people";

/** Turns true when the terms, the data agreement and a tried copy of the hosted database exist. Until then LADO online asks everybody for practice data only. */
export const OPEN_FOR_REAL: boolean = false;

/** Set to false, they are shown on this computer only, and online the page asks to write. */
export const PRICES_AGREED: boolean = true;

export const SALE_PARTS = ["registers", "trucks", "stock", "invoices", "books"] as const;
export type SalePart = (typeof SALE_PARTS)[number];
/** Euros a month without VAT, for a company with all its people. */
export const MONTHLY: Record<SalePart, number> = { registers: 149, trucks: 69, stock: 39, invoices: 129, books: 79 };
/** What a part switches on in the app. */
export const OPENS: Record<SalePart, Part[]> = { registers: [], trucks: ["trucks", "deals"], stock: ["stock"], invoices: ["invoices"], books: ["books"] };
/** Books are written from invoices, so they do not go without them. */
export const NEEDS_PART: Partial<Record<SalePart, SalePart>> = { books: "invoices" };
/** Loads and read papers that are in the price, and what more of them costs. */
export const INSIDE = { loads: 300, papers: 500 }, MORE = { loads: { each: 300, euros: 50 }, papers: { each: 100, euros: 12 } };
export const SERVICES = [["setup", 900], ["connect", 600], ["done", 3]] as const;
export type Service = (typeof SERVICES)[number][0];

/** Registers are always in. */
export function monthly(parts: readonly SalePart[], loads = INSIDE.loads, papers = INSIDE.papers): number {
  const on = new Set<SalePart>(["registers", ...parts]); for (const p of parts) { const n = NEEDS_PART[p]; if (n) on.add(n); }
  const over = (n: number, inside: number, m: { each: number; euros: number }) => Math.ceil(Math.max(0, n - inside) / m.each) * m.euros;
  return [...on].reduce((n, p) => n + MONTHLY[p], 0) + over(loads, INSIDE.loads, MORE.loads) + over(papers, INSIDE.papers, MORE.papers);
}
