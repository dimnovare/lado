// Deals, planned loads, trucks and yards of one company.

import { and, asc, desc, eq, inArray, ne, sql } from "drizzle-orm";
import { NEEDS_YES, placeOf, pilesOf, type Pile, type Place } from "@/core/board";
import { cleanCode, cleanDate, cleanText } from "@/core/clean";
import { cleanAmount, cleanPrice } from "@/core/money";
import type { readToken } from "@/core/driver";
import { countryOfPlace } from "@/core/places";
import { dealOf, listDeals, note, type Deal } from "./money";
import type { Db } from "./open";
import { changes, deals, invoiceLines, invoices, loads, papers, stockMoves, yards, type By } from "./schema";
import { addLoad, listLoads, type Load } from "./work";

const mineDeal = (companyId: number, id: number) => and(eq(deals.id, id), eq(deals.companyId, companyId));
export const getDeal = async (db: Db, companyId: number, id: number): Promise<Deal | null> => (await db.select().from(deals).where(mineDeal(companyId, id)))[0] ?? null;

export const DEAL_KEYS = ["ref", "material", "wasteCode", "kg", "until", "seller", "fromPlace", "fromCountry", "buyer", "toPlace", "toCountry", "buy", "sell", "haul"] as const;
export type DealKey = (typeof DEAL_KEYS)[number];
function cleanDeal(k: DealKey, v: string): string | number | null {
  if (k === "kg") { const t = cleanAmount(v); return t !== null && t > 0 ? t : null; } // tonnes in, kilograms kept
  if (k === "buy" || k === "sell" || k === "haul") return cleanPrice(v);
  if (k === "wasteCode") return cleanCode(v);
  if (k === "until") return cleanDate(v);
  if (k === "fromCountry" || k === "toCountry") return /^[A-Z]{2}$/.test(v.trim()) ? v.trim() : null;
  return cleanText(v);
}
/** id null makes a new one. A changed price or partner takes the yes back; loads that have left keep what they had. */
export async function saveDeal(db: Db, companyId: number, id: number | null, typed: Partial<Record<DealKey, string>>, who: string): Promise<{ id: number } | { bad: DealKey[] }> {
  const old = id ? await getDeal(db, companyId, id) : null, set: Partial<Record<DealKey, string | number | null>> = {}, bad: DealKey[] = [];
  if (id && !old) return { bad: ["ref"] };
  for (const k of DEAL_KEYS) { if (typed[k] === undefined) continue; const v = cleanDeal(k, typed[k]!); if (v === null && typed[k]!.trim()) bad.push(k); else set[k] = v; }
  for (const [place, country] of [["fromPlace", "fromCountry"], ["toPlace", "toCountry"]] as const) { const c = !set[country] && typeof set[place] === "string" ? countryOfPlace(set[place] as string) : null; if (c) set[country] = c; }
  if (!old && !set.ref) set.ref = await nextRef(db, companyId);
  if (old && set.ref === null) bad.push("ref");
  const [twin] = set.ref ? await db.select({ id: deals.id }).from(deals).where(and(eq(deals.companyId, companyId), eq(deals.ref, String(set.ref)))) : [];
  if (twin && twin.id !== id) bad.push("ref");
  // A deal nobody could recognise later is not a deal yet.
  if (!old && !bad.length && !set.material && !set.seller && !set.buyer) bad.push("material", "seller", "buyer");
  if (bad.length) return { bad };
  if (!old) { const [row] = await db.insert(deals).values({ ...(set as typeof deals.$inferInsert), companyId }).returning({ id: deals.id }); return row; }
  const other = NEEDS_YES.some((k) => k in set && set[k] !== old[k]);
  await db.transaction(async (tx) => {
    // The loads that have left keep the prices they left with.
    if (other && old.step === "yes") {
      const gone = (await tx.select().from(loads).where(and(eq(loads.companyId, companyId), eq(loads.planned, false)))).filter((l) => dealOf(l, [old]));
      for (const l of gone) await tx.update(loads).set({ dealId: old.id, buy: l.buy ?? old.buy, sell: l.sell ?? old.sell, haul: l.haul ?? old.haul }).where(eq(loads.id, l.id));
    }
    await tx.update(deals).set({ ...set, ...(other && { step: "wait", yesBy: null, yesAt: null }) } as Partial<typeof deals.$inferInsert>).where(eq(deals.id, old.id));
    if (other) await note(tx, companyId, who, "dealChanged", old.ref);
  });
  return { id: old.id };
}
/** The next number after the highest plain number in use, otherwise the year and 01. */
async function nextRef(db: Db, companyId: number): Promise<string> {
  const last = (await db.select({ ref: deals.ref }).from(deals).where(eq(deals.companyId, companyId))).flatMap((d) => (/^\d{3,9}$/.test(d.ref) ? [Number(d.ref)] : []));
  return String(last.length ? Math.max(...last) + 1 : `${String(new Date().getUTCFullYear()).slice(2)}01`);
}
export async function stepDeal(db: Db, companyId: number, id: number, step: Deal["step"], who: string): Promise<boolean> {
  const d = await getDeal(db, companyId, id);
  if (!d || !["wait", "yes", "done", "no"].includes(step)) return false;
  await db.update(deals).set({ step, ...(step === "yes" && { yesBy: who, yesAt: sql`now()` }) }).where(eq(deals.id, id));
  await note(db, companyId, who, { wait: "dealAgain", yes: "dealYes", done: "dealDone", no: "dealNo" }[step], d.ref);
  return true;
}
/** Trucks that are only thought of. They stand on the board until their weight arrives. */
export async function planLoads(db: Db, companyId: number, id: number, dates: string[]): Promise<number> {
  const d = await getDeal(db, companyId, id);
  if (!d || d.step !== "yes") return 0;
  let n = 0;
  for (const day of dates.slice(0, 20)) {
    if (!cleanDate(day)) continue;
    const r = await addLoad(db, companyId, Object.fromEntries(([["date", day], ["ref", d.ref], ["sender", d.seller], ["fromPlace", d.fromPlace], ["fromCountry", d.fromCountry], ["receiver", d.buyer], ["toPlace", d.toPlace], ["toCountry", d.toCountry], ["material", d.material], ["wasteCode", d.wasteCode]] as const).flatMap(([k, v]) => (v ? [[k, v]] : []))));
    if ("bad" in r) continue;
    await db.update(loads).set({ planned: true, dealId: d.id, byHand: [] }).where(eq(loads.id, r.id));
    n++;
  }
  return n;
}
export const dropPlanned = (db: Db, companyId: number, id: number) => db.delete(loads).where(and(eq(loads.id, id), eq(loads.companyId, companyId), eq(loads.planned, true)));

/* ---------- trucks ---------- */

export type OnBoard = { load: Load; place: Place; noted: boolean };
const today = () => new Date().toISOString().slice(0, 10);
export async function board(db: Db, companyId: number, all?: Load[]): Promise<OnBoard[]> {
  const list = all ?? (await listLoads(db, companyId, true)), signed = await db.select({ id: papers.loadId }).from(papers).where(and(eq(papers.companyId, companyId), inArray(papers.kind, ["note", "annex"]))), has = new Set(signed.map((s) => s.id)), day = today();
  return list.flatMap((load) => { const place = placeOf(load, has.has(load.id), day); return place ? [{ load, place, noted: has.has(load.id) }] : []; }).sort((a, b) => (a.load.date ?? "").localeCompare(b.load.date ?? ""));
}
/** The day of arrival and, when it is known, what the receiver weighed. A weight said once and changed later leaves a trace. */
export async function arrive(db: Db, companyId: number, id: number, day: string, kg: number | null = null, by: By = "person", who: string | null = null): Promise<void> {
  if (!cleanDate(day) || (kg !== null && (!Number.isSafeInteger(kg) || kg <= 0 || kg > 100_000))) return;
  await db.transaction(async (tx) => {
    const at = and(eq(loads.id, id), eq(loads.companyId, companyId), eq(loads.planned, false)), [old] = await tx.select({ there: loads.there }).from(loads).where(at).for("update");
    if (!old) return;
    await tx.update(loads).set({ arrived: day, ...(kg !== null && { there: kg }) }).where(at);
    if (kg !== null && kg !== old.there) await tx.insert(changes).values({ companyId, loadId: id, field: "there", before: old.there === null ? null : String(old.there), after: String(kg), by, who });
  });
}

/* ---------- the link for the driver ---------- */

const AFTER = 14; // days after arrival in which a photo or a weight may still come
/** The load a link opens, or null: the link was taken back, is too old, or the load is long done. */
export async function loadOfLink(db: Db, at: ReturnType<typeof readToken>): Promise<typeof loads.$inferSelect | null> {
  if (!at) return null;
  const [load] = await db.select().from(loads).where(and(eq(loads.id, at.loadId), eq(loads.companyId, at.companyId), eq(loads.linkNo, at.no)));
  return load && (!load.arrived || Date.parse(load.arrived) + AFTER * 86_400_000 >= Date.now()) ? load : null;
}
export const linkNoOf = async (db: Db, companyId: number, id: number): Promise<number | null> => (await db.select({ no: loads.linkNo }).from(loads).where(and(eq(loads.id, id), eq(loads.companyId, companyId))))[0]?.no ?? null;
/** Older links of this load stop working at once. */
export const takeLinkBack = (db: Db, companyId: number, id: number) => db.update(loads).set({ linkNo: sql`${loads.linkNo} + 1` }).where(and(eq(loads.id, id), eq(loads.companyId, companyId)));
/** An invoice counts on the weight, so from then on only the office changes it. */
export const hasInvoice = async (db: Db, companyId: number, id: number): Promise<boolean> => (await db.select({ id: invoices.id }).from(invoiceLines).innerJoin(invoices, eq(invoices.id, invoiceLines.invoiceId)).where(and(eq(invoiceLines.loadId, id), eq(invoices.companyId, companyId), ne(invoices.step, "no"))).limit(1)).length > 0;
/** Who drove this way last, offered for a load without a truck. */
export function lastCarrier(all: Load[], l: Load): string | null { return all.find((x) => !x.planned && x.carrier && x.toPlace === l.toPlace && x.fromPlace === l.fromPlace)?.carrier ?? null; }

/* ---------- yards ---------- */

export type Yard = typeof yards.$inferSelect;
export const listYards = (db: Db, companyId: number): Promise<Yard[]> => db.select().from(yards).where(eq(yards.companyId, companyId)).orderBy(asc(yards.id));
export async function saveYard(db: Db, companyId: number, id: number | null, y: { name: string; place: string }): Promise<number | null> {
  const name = y.name.trim().slice(0, 80), place = y.place.trim().slice(0, 120);
  if (!place) return null;
  if (!id) return (await db.insert(yards).values({ companyId, name: name || place, place }).returning({ id: yards.id }))[0].id;
  return (await db.update(yards).set({ name: name || place, place }).where(and(eq(yards.id, id), eq(yards.companyId, companyId))).returning({ id: yards.id }))[0]?.id ?? null;
}
export const removeYard = (db: Db, companyId: number, id: number) => db.delete(yards).where(and(eq(yards.id, id), eq(yards.companyId, companyId)));
/** tonnes: how much the permit allows; empty takes the limit away. */
export async function setLimit(db: Db, companyId: number, id: number, code: string, tonnes: string): Promise<boolean> {
  const [y] = await db.select().from(yards).where(and(eq(yards.id, id), eq(yards.companyId, companyId))), c = cleanCode(code), kg = cleanAmount(tonnes);
  if (!y || !c || (tonnes.trim() && (kg === null || kg <= 0))) return false;
  const { [c]: _, ...rest } = y.limits;
  await db.update(yards).set({ limits: kg ? { ...rest, [c]: kg } : rest }).where(eq(yards.id, id));
  return true;
}
export const listMoves = (db: Db, companyId: number) => db.select().from(stockMoves).where(eq(stockMoves.companyId, companyId)).orderBy(desc(stockMoves.date), desc(stockMoves.id));
export async function stock(db: Db, companyId: number, us: string, all?: Load[]): Promise<{ yard: Yard; piles: Pile[]; moves: Awaited<ReturnType<typeof listMoves>> }[]> {
  const [places, moves, list] = await Promise.all([listYards(db, companyId), listMoves(db, companyId), all ?? listLoads(db, companyId)]);
  return places.map((yard) => { const own = moves.filter((m) => m.yardId === yard.id); return { yard, moves: own, piles: pilesOf(yard, us, list, own) }; });
}
/** Somebody weighed or counted what really lies there. The difference to LADO's own number is kept as a move of that day. */
export async function countYard(db: Db, companyId: number, us: string, id: number, code: string, tonnes: string, who: string): Promise<number | null> {
  const c = cleanCode(code), kg = tonnes.trim() === "0" ? 0 : cleanAmount(tonnes), y = (await stock(db, companyId, us)).find((s) => s.yard.id === id);
  if (!y || !c || kg === null || kg < 0) return null;
  const differs = kg - (y.piles.find((p) => p.code === c)?.kg ?? 0);
  if (differs) { await db.insert(stockMoves).values({ companyId, yardId: id, date: today(), wasteCode: c, kg: differs, why: "count" }); await note(db, companyId, who, "counted", `${y.yard.name}: ${c} ${kg} kg`); }
  return differs;
}
/** Sorting turns one waste code into others; what is lost simply goes. */
export async function sortWaste(db: Db, companyId: number, us: string, id: number, from: string, tonnes: string, to: { code: string; tonnes: string }[], who: string): Promise<"bad" | "more" | null> {
  const c = cleanCode(from), kg = cleanAmount(tonnes), y = (await stock(db, companyId, us)).find((s) => s.yard.id === id), out = to.filter((x) => x.code.trim() || x.tonnes.trim()).map((x) => ({ code: cleanCode(x.code), kg: cleanAmount(x.tonnes) }));
  if (!y || !c || !kg || kg <= 0 || out.some((o) => !o.code || !o.kg || o.kg <= 0)) return "bad";
  if (kg > (y.piles.find((p) => p.code === c)?.kg ?? 0) || out.reduce((n, o) => n + o.kg!, 0) > kg) return "more";
  await db.insert(stockMoves).values([{ code: c, kg: -kg }, ...out.map((o) => ({ code: o.code!, kg: o.kg! }))].map((m) => ({ companyId, yardId: id, date: today(), wasteCode: m.code, kg: m.kg, why: "sort" as const })));
  await note(db, companyId, who, "sorted", `${y.yard.name}: ${c} ${kg} kg`);
  return null;
}
export { listDeals };
/** Prices said for single loads. They stand above the prices of the deal. */
export const setPrices = (db: Db, companyId: number, ids: number[], set: Partial<Record<"buy" | "sell" | "haul", number | null>>) =>
  ids.length ? db.update(loads).set(set).where(and(eq(loads.companyId, companyId), inArray(loads.id, ids))) : Promise.resolve();
