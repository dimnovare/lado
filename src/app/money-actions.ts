"use server";

import { goodLast } from "@/core/number";
import { redirect } from "next/navigation";
import type { AccountKind, Move } from "@/core/books";
import { cleanIban } from "@/core/iban";
import { cleanInvoice } from "@/core/invoice-form";
import type { InvoiceStep, LoadForMoney } from "@/core/invoice";
import { cleanMoney, cleanPrice } from "@/core/money";
import { partyKey } from "@/core/cards";
import { showCode, showDate } from "@/core/clean";
import { cleanPct, cleanSlackKg } from "@/core/slack";
import { settleTax } from "@/core/vat";
import type { Own } from "@/core/einvoice";
import { accept, addAccount, saveTheirs, addHand, closeMonth, creditSale, decide, freeRow, insertSale, moneyBook, openMonth, orderPayments, ownOf, payFor, removeHand, removeInvoice, rowAccount, saveInvoice, saveOwn, takeInvoice, unorder, writeSale } from "@/db/money";
import { savePrefs } from "@/db/papers";
import { saveSlack } from "@/db/slack";
import { setPrices } from "@/db/deals";
import { done, here, number } from "@/app/ask";

// Everything about money. Each call asks for the right it needs, and the rules themselves live in src/db/money.ts.

const STEPS = ["wait", "yes", "no"] as const;
export type Said = "open" | "closed" | "paid" | "ordered" | "gone" | null;
export async function sayInvoice(id: number, step: InvoiceStep, why = ""): Promise<Said> {
  const { db, company, who } = await here("approve");
  if (!STEPS.includes(step)) return "gone";
  const r = await decide(db, company, number(id), step, who, String(why)); done(); return r;
}
/** Yes to every invoice in which everything fits. The server looks at each of them again. */
export async function yesToAll(ids: number[]): Promise<void> {
  const { db, company, who } = await here("approve"), fit = new Set((await moneyBook(db, company)).invoices.filter((i) => i.way === "in" && i.step === "wait" && !i.open.length && i.source !== "words").map((i) => i.id));
  for (const id of ids.slice(0, 500)) if (fit.has(id)) await decide(db, company, id, "yes", who);
  done();
}
export async function acceptFinding(id: number, which: string): Promise<void> { const { db, company, who } = await here("approve"); await accept(db, company, number(id), String(which), who); done(); }
/** Into the bin. Says where it lies there, so that it can be taken back at once. */
export async function dropInvoice(id: number): Promise<{ bin: number; to: string } | null> { const { db, company, who } = await here("approve"), bin = await removeInvoice(db, company, number(id), who); done(); return bin ? { bin, to: "/money" } : null; }

export type FormSaid = { bad: string[] } | { stop: "closed" | "paid" | "ordered" } | null;
export async function editInvoice(id: number, typed: unknown): Promise<FormSaid> {
  const { db, company, who } = await here("approve"), { data, bad } = cleanInvoice("in", typed);
  if (bad.length) return { bad };
  const old = (await moneyBook(db, company)).invoices.find((i) => i.id === number(id));
  if (!old) return null;
  const stop = await saveInvoice(db, company, old.id, { ...data, currency: old.currency }, who); done();
  return stop ? { stop } : null;
}
export async function typeInvoice(typed: unknown): Promise<FormSaid> {
  const { db, company } = await here("approve"), { data, bad } = cleanInvoice("in", typed);
  if (!data.party) bad.push("party");
  if (!data.lines.length) bad.push("0.net");
  if (bad.length) return { bad };
  const id = await takeInvoice(db, company, data, { source: "hand" }); done();
  redirect(`/money/${id}`);
}
/** A sales invoice that has no load, for example for sorting work. */
export async function typeSale(typed: unknown): Promise<FormSaid> {
  const { db, company, who, country } = await here("money"), { data, bad } = cleanInvoice("out", typed);
  if (!data.party) bad.push("party");
  if (!data.date) bad.push("date");
  if (!data.lines.length) bad.push("0.net");
  if (bad.length) return { bad };
  const s = settleTax(data, country), id = await insertSale(db, company, { party: s.party, code: s.code, vatNo: s.vatNo, address: data.address, country: data.country, kind: s.kind, lines: s.lines, date: s.date, due: s.due }, who); done();
  if (!id) return { stop: "closed" };
  redirect(`/money/${id}`);
}

/** The words of a line are the values themselves, so they read the same in every language. */
const lineWords = (l: LoadForMoney & { wasteCode?: string | null }) => [l.material ?? (l.wasteCode ? showCode(l.wasteCode) : null), l.ref, l.date && showDate(l.date), l.truck].filter(Boolean).join(", ");
export async function writeInvoice(loadIds: number[]): Promise<"no" | void> {
  const { db, company, who } = await here("money"), id = await writeSale(db, company, loadIds.map(number).filter(Boolean).slice(0, 500), who, lineWords); done();
  if (!id) return "no";
  redirect(`/money/${id}`);
}
export async function takeBack(id: number): Promise<void> { const { db, company, who } = await here("money"), made = await creditSale(db, company, number(id), who); done(); if (made) redirect(`/money/${made}`); }
/** Prices of one load or of several with the same buyer. An empty field takes the price away. */
export async function priceLoads(ids: number[], typed: { buy?: string; sell?: string; haul?: string }): Promise<string[]> {
  const { db, company } = await here("approve"), set: Partial<Record<"buy" | "sell" | "haul", number | null>> = {}, bad: string[] = [];
  for (const k of ["buy", "sell", "haul"] as const) { const v = typed[k]; if (v === undefined) continue; const c = v.trim() ? cleanPrice(v) : null; if (v.trim() && (c === null || c < 0)) bad.push(k); else set[k] = c; }
  if (!bad.length && Object.keys(set).length) { await setPrices(db, company, ids.map(number).filter(Boolean).slice(0, 500), set); done(); }
  return bad;
}

/** How far weights may be apart: for everybody (name null), or for one company, for which at least one of the two has to be typed. Returns the fields that could not be understood. */
export async function keepSlack(name: string | null, typed: { kg: string; pct: string }): Promise<("name" | "kg" | "pct")[]> {
  const { db, company, who } = await here("money"), kg = cleanSlackKg(typed.kg), pct = cleanPct(typed.pct), bad: ("name" | "kg" | "pct")[] = [];
  if (name !== null && !partyKey(String(name))) bad.push("name");
  if (kg === null || (name !== null && !String(typed.kg).trim() && !String(typed.pct).trim())) bad.push("kg"); if (pct === null) bad.push("pct");
  if (!bad.length) { await saveSlack(db, company, name === null ? null : String(name).slice(0, 200), { kg: kg!, pct: pct! }, who); done(); }
  return bad;
}
export async function dropSlack(name: string): Promise<void> { const { db, company, who } = await here("money"); await saveSlack(db, company, String(name), null, who); done(); }

/* ---------- bank ---------- */

export type Made = { name: string; file: string; n: number } | "iban" | "none";
export async function makePayments(ids: number[], day: string): Promise<Made> {
  const { db, company, who } = await here("money");
  const r = await orderPayments(db, company, ids.map(number).filter(Boolean).slice(0, 1000), String(day), who).catch((e: Error) => { if (e.message === "already in a payment file") return "none" as const; throw e; }); done();
  return typeof r === "string" ? r : { name: r.name, file: r.file, n: r.ids.length };
}
export async function unpay(id: number): Promise<void> { const { db, company, who } = await here("money"); await unorder(db, company, number(id), who); done(); }
export async function rowIs(rowId: number, what: { invoice: number } | { account: string }): Promise<boolean> {
  const { db, company, who } = await here("money"), id = number(rowId);
  const ok = "invoice" in what ? await payFor(db, company, id, number(what.invoice), who) : await rowAccount(db, company, id, String(what.account)); done(); return ok;
}
export async function rowAgain(rowId: number): Promise<void> { const { db, company, who } = await here("money"); await freeRow(db, company, number(rowId), who); done(); }

/* ---------- books ---------- */

export async function writeEntry(typed: { date: string; text: string; moves: { account: string; debit: string; credit: string }[] }): Promise<"date" | "closed" | "balance" | null> {
  const { db, company, who } = await here("money"), money = (v: unknown) => { const s = String(v ?? "").trim(); return s ? cleanMoney(s) : 0; };
  const moves = (Array.isArray(typed.moves) ? typed.moves : []).slice(0, 200).filter((m) => m.account || m.debit || m.credit).map((m): Move | null => { const debit = money(m.debit), credit = money(m.credit); return debit === null || credit === null ? null : { account: String(m.account), debit, credit }; });
  if (moves.some((m) => !m)) return "balance";
  const r = await addHand(db, company, { date: String(typed.date), text: String(typed.text ?? "").trim().slice(0, 300), moves: moves as Move[] }, who); done(); return r;
}
export async function dropEntry(id: number): Promise<void> { const { db, company, who } = await here("money"); await removeHand(db, company, number(id), who); done(); }
export async function makeAccount(a: { code: string; name: string; kind: AccountKind }): Promise<boolean> { const { db, company } = await here("money"), ok = await addAccount(db, company, { code: String(a.code), name: String(a.name), kind: a.kind }); done(); return ok; }
export async function keepTheirs(typed: Record<string, string>): Promise<string[]> { const { db, company } = await here("money"), bad = await saveTheirs(db, company, Object.fromEntries(Object.entries(typed ?? {}).slice(0, 200).map(([k, v]) => [k, String(v)]))); if (!bad.length) done(); return bad; }
export async function closeBooks(month: string): Promise<boolean> { const { db, company, who } = await here("money"), ok = await closeMonth(db, company, String(month), who); done(); return ok; }
export async function openBooks(): Promise<void> { const { db, company, who } = await here("money"); await openMonth(db, company, who); done(); }

const OWN = ["code", "vatNo", "address", "town", "zip", "iban", "bank", "email", "phone"] as const;
/** Only the fields that are given change. Returns the ones LADO does not understand. */
export async function saveOurs(typed: Partial<Record<(typeof OWN)[number], string>>): Promise<string[]> {
  const { db, company } = await here("money"), own: Partial<Omit<Own, "name" | "country">> = {}, bad: string[] = [];
  for (const k of OWN) { if (typed[k] === undefined) continue; const v = String(typed[k]).trim().slice(0, 200); own[k] = v || null; }
  if (own.iban) { const c = cleanIban(own.iban); if (c) own.iban = c; else bad.push("iban"); }
  if (own.vatNo) own.vatNo = own.vatNo.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (!bad.length) { await saveOwn(db, company, { ...ownOfOnly(await moneyBook(db, company)), ...own }); done(); }
  return bad;
}
const ownOfOnly = (b: Awaited<ReturnType<typeof moneyBook>>) => { const { name: _, country: __, ...own } = ownOf(b.company); return own; };
/** The last number of the program before. Empty: LADO counts in its own way. */
export async function keepLastNo(typed: string): Promise<boolean> {
  const { db, company } = await here("money"), v = String(typed).trim();
  if (v && !goodLast(v)) return false;
  await savePrefs(db, company, { lastNo: v || null }); done(); return true;
}
export async function moneyRules(set: { payBy?: string; auto?: string }): Promise<boolean> {
  const { db, company } = await here("money"), auto = set.auto === undefined ? undefined : set.auto.trim() ? cleanMoney(set.auto) : 0;
  if (auto === null || (auto !== undefined && (auto < 0 || auto > 100_000_00))) return false;
  if (set.payBy !== undefined && set.payBy !== "sent" && set.payBy !== "there") return false;
  await savePrefs(db, company, { ...(set.payBy && { payBy: set.payBy as "sent" | "there" }), ...(auto !== undefined && { auto }) }); done(); return true;
}
