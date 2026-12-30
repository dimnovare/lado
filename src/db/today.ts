// The first page of the day: what waits for a person, the most pressing first, and what LADO did without one.

import { and, eq, gte, inArray, isNotNull, sql } from "drizzle-orm";
import { daysBetween, isFull, type Place } from "@/core/board";
import { stepOf } from "@/core/check";
import { difference } from "@/core/invoice";
import type { Part } from "@/core/people";
import { board, listDeals, stock, type OnBoard } from "./deals";
import { before, entries, leftOf, listRows, moneyBook, monthAfter, payable, toInvoice, type Invoice } from "./money";
import type { Db } from "./open";
import { offLoads, slacksOf } from "./slack";
import { bankRows, changes, invoices, loads, papers, pays } from "./schema";
import { countOpen, type Load } from "./work";

/** n: how many. The rest is what one line has to say. first: it holds something else up, or money is lost by waiting. */
export type Thing =
  | { key: "questions"; first: true; n: number } | { key: "papers"; first: true; n: number } | { key: "invoices"; first: boolean; n: number; differ: number; more: number }
  | { key: "late"; first: true; n: number; sum: number } | { key: "pay"; first: boolean; n: number; sum: number } | { key: "bank"; first: false; n: number } | { key: "bill"; first: false; n: number; loads: number }
  | { key: "trucks"; first: boolean; n: number; days: number } | { key: "back"; first: false; n: number; days: number } | { key: "weights"; first: true; n: number; less: number } | { key: "deals"; first: true; n: number }
  | { key: "send"; first: false; n: number } | { key: "month"; first: false; n: number; month: string } | { key: "full"; first: true; n: number; place: string };
export type Things = { list: Thing[]; places: Record<Place, number>; done: { key: "loads" | "rules" | "papers" | "invoices" | "bank"; n: number }[] };

const day = (n = 0) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
export async function things(db: Db, company: { id: number; name: string }, all: Load[], openPapers: number, see: { parts: Part[]; loads: boolean; approve: boolean; money: boolean }): Promise<Things> {
  const on = (p: Part) => see.parts.includes(p), list: Thing[] = [], today = day(), id = company.id;
  const [trucks, dealsNow, yards, book, done] = await Promise.all([on("trucks") ? board(db, id) : [] as OnBoard[], on("deals") ? listDeals(db, id) : [], on("stock") ? stock(db, id, company.name, all) : [], on("invoices") && see.approve ? moneyBook(db, id) : null, doneAlone(db, id)]);
  const places = { needs: 0, found: 0, road: 0, paper: 0 }; for (const t of trucks) places[t.place]++;

  const questions = countOpen(all);
  if (questions) list.push({ key: "questions", first: true, n: questions });
  if (openPapers) list.push({ key: "papers", first: true, n: openPapers });
  const asks = dealsNow.filter((d) => d.step === "wait").length;
  if (asks && see.approve) list.push({ key: "deals", first: true, n: asks });
  const bare = trucks.filter((t) => t.place === "needs"), soon = bare.length ? Math.min(...bare.map((t) => daysBetween(today, t.load.date ?? today))) : 0;
  if (bare.length) list.push({ key: "trucks", first: soon <= 1, n: bare.length, days: Math.max(0, soon) });
  if (on("trucks")) { const off = offLoads(all, await slacksOf(db, id)), sum = off.reduce((n, o) => n + o.off.differ, 0); if (off.length) list.push({ key: "weights", first: true, n: off.length, less: Math.max(0, -sum) }); }
  for (const y of yards) { const full = y.piles.filter(isFull).length; if (full) list.push({ key: "full", first: true, n: full, place: y.yard.name }); }
  if (book) {
    const waits = book.invoices.filter((i) => i.way === "in" && i.step === "wait"), differ = waits.filter((i) => i.open.length);
    if (waits.length) list.push({ key: "invoices", first: waits.some((i) => dueSoon(i, 3)), n: waits.length, differ: differ.length, more: differ.reduce((n, i) => n + Math.max(0, difference(i.open)), 0) });
  }
  if (book && see.money) {
    const late = book.invoices.filter((i) => i.way === "out" && i.late), pay = payable(book).filter((i) => dueSoon(i, 5));
    if (late.length) list.push({ key: "late", first: true, n: late.length, sum: late.reduce((n, i) => n + leftOf(i), 0) });
    if (pay.length) list.push({ key: "pay", first: pay.some((i) => dueSoon(i, 1)), n: pay.length, sum: pay.reduce((n, i) => n + leftOf(i), 0) });
    const rows = await listRows(db, id, book), ask = rows.filter((r) => r.left > 0).length, bill = toInvoice(book, null);
    if (ask) list.push({ key: "bank", first: false, n: ask });
    if (bill.length) list.push({ key: "bill", first: false, n: bill.length, loads: bill.reduce((n, g) => n + g.loads.length, 0) });
    if (on("books")) {
      // The month before this one, or the one after the last closed month, when it is over.
      const start = (await entries(db, id, book))[0]?.date.slice(0, 7) ?? null, month = book.prefs.closedTo ? monthAfter(book.prefs.closedTo) : start;
      if (month && month < today.slice(0, 7)) list.push({ key: "month", first: false, n: before(book, rows, month, start).filter((b) => b.n > 0 && b.key !== "loads").reduce((n, b) => n + b.n, 0), month });
    }
  }
  const back = trucks.filter((t) => t.place === "paper");
  if (back.length) list.push({ key: "back", first: false, n: back.length, days: Math.max(...back.map((t) => daysBetween(t.load.arrived ?? t.load.date ?? today, today))) });
  const ready = all.filter((l) => stepOf(l) === "ready").length;
  if (ready) list.push({ key: "send", first: false, n: ready });
  return { list: see.loads ? list : [], places, done };
}
const dueSoon = (i: Invoice, days: number) => !!i.due && i.due <= day(days);

/** Seven days of work nobody had to do. */
async function doneAlone(db: Db, companyId: number): Promise<Things["done"]> {
  const since = `${day(-7)}T00:00:00Z`, n = sql<number>`count(*)::int`;
  const [came, filled, placed, fits, rows] = await Promise.all([
    db.select({ n }).from(loads).where(and(eq(loads.companyId, companyId), isNotNull(loads.sourceId), gte(loads.createdAt, since))),
    db.select({ n }).from(changes).where(and(eq(changes.companyId, companyId), inArray(changes.by, ["rule", "paper"]), gte(changes.createdAt, since))),
    db.select({ n }).from(papers).where(and(eq(papers.companyId, companyId), eq(papers.alone, true), gte(papers.createdAt, since))),
    db.select({ n }).from(invoices).where(and(eq(invoices.companyId, companyId), eq(invoices.saidBy, "LADO"), gte(invoices.createdAt, since))),
    db.select({ n: sql<number>`count(distinct ${pays.rowId})::int` }).from(pays).innerJoin(bankRows, eq(bankRows.id, pays.rowId)).where(and(eq(pays.companyId, companyId), gte(bankRows.createdAt, since))),
  ]);
  return ([["loads", came], ["rules", filled], ["papers", placed], ["invoices", fits], ["bank", rows]] as const).flatMap(([key, r]) => (r[0].n ? [{ key, n: r[0].n }] : []));
}
