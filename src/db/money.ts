// Invoices, payments and books of one company. Every function takes the company and touches only its rows. What was done with money is written down in the money log.

import { and, asc, desc, eq, inArray, isNull, sql, isNotNull } from "drizzle-orm";
import { endToEnd, fit, paymentFile, type BankRow, type OpenInvoice } from "@/core/bank";
import { accountFor, balanced, CHART, entryOfInvoice, entryOfRow, type Account, type Before, type Entry, type Move } from "@/core/books";
import { partyKey } from "@/core/cards";
import type { Own } from "@/core/einvoice";
import { cleanIban, makeReference } from "@/core/iban";
import { HOLES, loadOf, lookOver, sumUp, weightOf, type Finding, type InvoiceData, type InvoiceStep, type Known, type Line, type LoadForMoney } from "@/core/invoice";
import { times } from "@/core/money";
import { plain } from "@/core/places";
import { rateFor, settleTax, taxOfSale } from "@/core/vat";
import type { Db } from "./open";
import { nextNumber } from "@/core/number";
import { throwInvoice } from "./bin";
import { getPrefs, savePrefs, type Prefs } from "./papers";
import { slacksFrom } from "./slack";
import { bankRows, companies, deals, handEntries, invoiceLines, invoices, loads, moneyLog, papers, parties, pays } from "./schema";

type Tx = Db | Parameters<Parameters<Db["transaction"]>[0]>[0];
export type Deal = typeof deals.$inferSelect;
export type InvoiceRow = typeof invoices.$inferSelect;
export type Invoice = Omit<InvoiceRow, keyof InvoiceData> & InvoiceData & { lines: Line[]; paid: number; findings: Finding[]; open: Finding[]; late: boolean; back: boolean };
const mine = (companyId: number, id: number) => and(eq(invoices.id, id), eq(invoices.companyId, companyId));
export const note = (db: Tx, companyId: number, who: string, what: string, about = "") => db.insert(moneyLog).values({ companyId, who, what, about: about.slice(0, 500) });
export const listLog = (db: Db, companyId: number, most = 200) => db.select().from(moneyLog).where(eq(moneyLog.companyId, companyId)).orderBy(desc(moneyLog.id)).limit(most);

/** One thing at a time with the money of a company, so that what was looked at still holds when it is written. */
const inTurn = <T>(db: Db, companyId: number, work: (db: Db) => Promise<T>): Promise<T> => db.transaction(async (tx) => {
  await tx.select({ id: companies.id }).from(companies).where(eq(companies.id, companyId)).for("no key update");
  return work(tx as unknown as Db);
});

/* ---------- loads with their prices ---------- */

export const papersOfInvoices = async (db: Db, companyId: number): Promise<Set<number>> => new Set((await db.select({ id: invoices.paperId }).from(invoices).where(and(eq(invoices.companyId, companyId), isNotNull(invoices.paperId)))).map((i) => i.id!));
export const listDeals = (db: Db, companyId: number): Promise<Deal[]> => db.select().from(deals).where(eq(deals.companyId, companyId)).orderBy(desc(deals.id));
type Raw = typeof loads.$inferSelect;
/** The deal of a load: the one a person chose, otherwise the one with the same number. */
export const dealOf = (l: Pick<Raw, "dealId" | "ref">, all: Deal[]) => all.find((d) => d.id === l.dealId) ?? (l.ref ? all.find((d) => plain(d.ref) === plain(l.ref!)) : undefined);
export const priced = (l: Raw, all: Deal[]): LoadForMoney => {
  const d = dealOf(l, all), ok = d && d.step !== "no" ? d : undefined;
  return { id: l.id, ref: l.ref, date: l.date, sender: l.sender, receiver: l.receiver, carrier: l.carrier, truck: l.truck, trailer: l.trailer, ticket: l.ticket, material: l.material, fromPlace: l.fromPlace, toPlace: l.toPlace, kg: l.kg, there: l.there, agreed: { buy: l.buy ?? ok?.buy ?? null, sell: l.sell ?? ok?.sell ?? null, haul: l.haul ?? ok?.haul ?? null } };
};
export async function loadsForMoney(db: Db, companyId: number): Promise<LoadForMoney[]> {
  const [all, list] = await Promise.all([db.select().from(loads).where(and(eq(loads.companyId, companyId), eq(loads.planned, false))).orderBy(sql`${loads.date} desc nulls first`, desc(loads.id)), listDeals(db, companyId)]);
  return all.map((l) => priced(l, list));
}

/* ---------- invoices ---------- */

const lineOf = (l: typeof invoiceLines.$inferSelect): Line => ({ text: l.text, qty: l.qty, unit: l.unit, price: l.price, net: l.net, rate: l.rate, tax: l.tax, loadId: l.loadId, account: l.account });
const today = () => new Date().toISOString().slice(0, 10);
export type MoneyBook = { invoices: Invoice[]; loads: LoadForMoney[]; known: Known; prefs: Prefs; company: typeof companies.$inferSelect };

/** Everything about money at once: invoices with their lines, what was paid, and what LADO finds in them. */
export async function moneyBook(db: Db, companyId: number): Promise<MoneyBook> {
  const [rows, lines, paid, goods, cards, prefs, [company]] = await Promise.all([
    db.select().from(invoices).where(eq(invoices.companyId, companyId)).orderBy(sql`${invoices.date} desc nulls first`, desc(invoices.id)),
    db.select({ line: invoiceLines }).from(invoiceLines).innerJoin(invoices, eq(invoices.id, invoiceLines.invoiceId)).where(eq(invoices.companyId, companyId)).orderBy(asc(invoiceLines.no)),
    db.select({ id: pays.invoiceId, sum: sql<number>`sum(${pays.amount})::int` }).from(pays).where(eq(pays.companyId, companyId)).groupBy(pays.invoiceId),
    loadsForMoney(db, companyId), db.select().from(parties).where(eq(parties.companyId, companyId)), getPrefs(db, companyId), db.select().from(companies).where(eq(companies.id, companyId)),
  ]);
  const by = new Map<number, Line[]>(); for (const { line } of lines) by.set(line.invoiceId, [...(by.get(line.invoiceId) ?? []), lineOf(line)]);
  const sums = new Map(paid.map((p) => [p.id, p.sum]));
  // A sales invoice that was taken back and its credit note settle each other.
  const undone = new Set(rows.flatMap((r) => (r.creditOf ? [r.id, r.creditOf] : [])));
  const known: Known = {
    loads: goods, parties: new Map(cards.map((c) => [c.key, { banks: c.banks }])), country: company.country, payBy: prefs.payBy, closedTo: prefs.closedTo, slacks: slacksFrom(prefs, cards),
    others: rows.map((r) => ({ id: r.id, way: r.way, number: r.number, party: r.party, total: r.total, date: r.date, kind: r.kind, step: r.step, loadIds: (by.get(r.id) ?? []).flatMap((l) => l.loadId ?? []) })),
  };
  return {
    loads: goods, known, prefs, company,
    invoices: rows.map((r) => {
      const inv = { ...r, lines: by.get(r.id) ?? [] }, findings = r.step === "no" || r.way === "out" ? [] : lookOver(inv, r.step === "yes" ? { ...known, closedTo: null } : known);
      const back = undone.has(r.id), got = back ? (r.total ?? 0) : (sums.get(r.id) ?? 0);
      return { ...inv, back, paid: got, findings, open: r.step === "wait" ? findings.filter((f) => f.level === "stop" && !r.accepted.includes(tag(f))) : [], late: r.step === "yes" && !!r.due && r.due < today() && Math.abs(r.total ?? 0) > Math.abs(got) && (r.total ?? 0) > 0 };
    }),
  };
}
export const countryOf = async (db: Db, companyId: number) => (await db.select({ country: companies.country }).from(companies).where(eq(companies.id, companyId)))[0]?.country ?? "EE";
export const invoiceOf = async (db: Db, companyId: number, paperId: number) => (await db.select({ id: invoices.id }).from(invoices).where(and(eq(invoices.companyId, companyId), eq(invoices.paperId, paperId))))[0]?.id ?? null;
/** Which finding this is, so that a person accepts this one and not another that comes later. */
export const tag = (f: Finding) => [f.key, f.line ?? "", f.is ?? "", f.was ?? "", f.text ?? ""].join(":");
export const leftOf = (i: Pick<Invoice, "total" | "paid">) => (i.total ?? 0) - i.paid;

const putLines = (tx: Tx, invoiceId: number, lines: Line[]) => (lines.length ? tx.insert(invoiceLines).values(lines.slice(0, 500).map((l, no) => ({ ...l, text: l.text.slice(0, 300), unit: l.unit.slice(0, 12), invoiceId, no }))) : undefined);
const headOf = ({ lines: _, ...i }: InvoiceData) => ({ ...i, party: i.party?.slice(0, 200) ?? null, number: i.number?.slice(0, 60) ?? null, reference: i.reference?.slice(0, 40) ?? null, iban: i.iban?.slice(0, 40) ?? null });

/** Puts lines to loads by the numbers on them. One line for one single load may get it by the paper as a whole. */
export function match(i: InvoiceData, all: LoadForMoney[], words = ""): InvoiceData {
  if (i.kind === "other" || i.way !== "in") return i;
  const us = i.party ? partyKey(i.party) : "", side = all.filter((l) => partyKey((i.kind === "goods" ? l.sender : l.carrier) ?? "") === us), pool = side.length ? side : all;
  const lines = i.lines.map((l) => (l.loadId ? l : { ...l, loadId: (loadOf(l, pool) ?? loadOf(l, all))?.id ?? null }));
  if (lines.length === 1 && !lines[0].loadId && words) { const one = loadOf({ ...lines[0], text: words.slice(0, 5000) }, pool); if (one) lines[0] = { ...lines[0], loadId: one.id }; }
  return { ...i, lines };
}

/** A new invoice from a seller. The same paper is never two invoices. Returns its number in LADO. */
export async function takeInvoice(db: Db, companyId: number, data: InvoiceData, from: { source: InvoiceRow["source"]; paperId?: number | null; words?: string }): Promise<number> {
  return inTurn(db, companyId, async (db) => {
    const book = await moneyBook(db, companyId), inv = match(settleTax(data, book.company.country), book.loads, from.words);
    // An invoice whose lines were not read still has one line, so that its sum can go to a load and to the books.
    if (!inv.lines.length && inv.net !== null) inv.lines = [{ text: "", qty: null, unit: "t", price: null, net: inv.net, rate: inv.vat && inv.net ? Math.round((inv.vat * 100) / inv.net) : 0, tax: inv.vat ? "home" : "free", loadId: null, account: null }];
    // A number from the browser may be a load of another company.
    const own = new Set(book.loads.map((l) => l.id)); inv.lines = inv.lines.map((l) => ({ ...l, loadId: l.loadId && own.has(l.loadId) ? l.loadId : null }));
    const id = await db.transaction(async (tx) => {
      if (from.paperId) { const [old] = await tx.select({ id: invoices.id }).from(invoices).where(and(eq(invoices.companyId, companyId), eq(invoices.paperId, from.paperId))); if (old) return old.id; }
      const [row] = await tx.insert(invoices).values({ ...headOf(inv), companyId, source: from.source, paperId: from.paperId ?? null }).returning({ id: invoices.id });
      await putLines(tx, row.id, inv.lines);
      if (from.paperId) await tx.update(papers).set({ kind: "invoice", settled: true, alone: true, loadId: inv.lines.find((l) => l.loadId)?.loadId ?? null }).where(and(eq(papers.id, from.paperId), eq(papers.companyId, companyId)));
      return row.id;
    });
    await yesByRule(db, companyId, id);
    return id;
  });
}
/** The company may let LADO say yes to small invoices in which nothing at all has to be looked at. */
export async function yesByRule(db: Db, companyId: number, id: number): Promise<boolean> {
  const book = await moneyBook(db, companyId), i = book.invoices.find((x) => x.id === id);
  if (!i || i.way !== "in" || i.step !== "wait" || !book.prefs.auto || !i.total || i.total < 0 || i.total > book.prefs.auto || i.findings.length || i.source === "words" || i.kind === "other") return false;
  // The first yes to a seller and to every new bank account is always said by a person.
  if (!i.iban || !i.party || !book.known.parties.get(partyKey(i.party))?.banks.includes(i.iban)) return false;
  return (await decide(db, companyId, id, "yes", "LADO")) === null;
}

/** Saves what a person typed. Whoever changes an invoice with a yes takes the yes back. */
export async function saveInvoice(db: Db, companyId: number, id: number, data: InvoiceData & Partial<Pick<InvoiceRow, "country" | "address">>, who: string): Promise<"closed" | "paid" | "ordered" | null> {
  return inTurn(db, companyId, async (db) => {
    const book = await moneyBook(db, companyId), old = book.invoices.find((i) => i.id === id);
    if (!old) return null;
    // An invoice we wrote is with the buyer. It is taken back, never changed.
    if (old.way === "out" || locked(old, book.prefs)) return "closed";
    if (old.paid) return "paid";
    if (old.step === "yes" && old.orderedAt) return "ordered";
    const inv = settleTax(data, book.company.country), { country, address, ...rest } = inv, ids = new Set(book.loads.map((l) => l.id));
    await db.transaction(async (tx) => {
      await tx.update(invoices).set({ ...headOf(rest), way: old.way, ...(country !== undefined && { country }), ...(address !== undefined && { address }), step: "wait", saidBy: null, saidAt: null, orderedAt: null }).where(mine(companyId, id));
      await tx.delete(invoiceLines).where(eq(invoiceLines.invoiceId, id));
      await putLines(tx, id, inv.lines.map((l) => ({ ...l, loadId: l.loadId && ids.has(l.loadId) ? l.loadId : null })));
      await note(tx, companyId, who, "changed", `${old.party ?? ""} ${old.number ?? id}`);
    });
    return null;
  });
}
const locked = (i: { date: string | null; step: InvoiceStep }, p: Pick<Prefs, "closedTo">) => i.step === "yes" && !!p.closedTo && !!i.date && i.date.slice(0, 7) <= p.closedTo;

/** yes, no or wait again. Returns why it could not be done. */
export async function decide(db: Db, companyId: number, id: number, step: InvoiceStep, who: string, why = ""): Promise<"open" | "closed" | "paid" | "ordered" | "gone" | null> {
  return inTurn(db, companyId, async (db) => {
    const book = await moneyBook(db, companyId), i = book.invoices.find((x) => x.id === id);
    if (!i || i.way !== "in") return "gone";
    if (locked(i, book.prefs)) return "closed";
    if (i.step === "yes" && step !== "yes" && i.paid) return "paid";
    // It may be on its way to the bank already. Whoever may see the bank takes it out of the payment file first.
    if (i.step === "yes" && step !== "yes" && i.orderedAt) return "ordered";
    if (step === "yes" && i.step === "yes") return null;
    // A refused invoice waits again first, because its questions are only asked while it waits.
    if (step === "yes" && (i.step === "no" || i.open.length)) return "open";
    await db.transaction(async (tx) => {
      await tx.update(invoices).set({ step, saidBy: step === "wait" ? null : who, saidAt: step === "wait" ? null : sql`now()`, note: why.trim().slice(0, 500) || null, ...(step !== "yes" && { orderedAt: null }) }).where(mine(companyId, id));
      await note(tx, companyId, who, step === "wait" ? "again" : step, `${i.party ?? ""} ${i.number ?? id}`);
      if (step === "yes" && i.party) {
        // The account the books use is written down now. What is learned about the seller later does not move this invoice.
        if (i.kind === "other") { const [card] = await tx.select({ account: parties.account }).from(parties).where(and(eq(parties.companyId, companyId), eq(parties.key, partyKey(i.party)))); await tx.update(invoiceLines).set({ account: accountFor("in", "other", { account: null, tax: "home" }, card?.account) }).where(and(eq(invoiceLines.invoiceId, id), isNull(invoiceLines.account))); }
        await learn(tx, companyId, i);
      }
    });
    return null;
  });
}
/** After a yes the seller is known: next time its bank account and registry code are not new. */
async function learn(tx: Tx, companyId: number, i: InvoiceData) {
  const key = partyKey(i.party!), [old] = await tx.select().from(parties).where(and(eq(parties.companyId, companyId), eq(parties.key, key)));
  const banks = [...new Set([...(old?.banks ?? []), ...(i.iban ? [i.iban] : [])])], account = i.kind === "other" ? (i.lines.find((l) => l.account)?.account ?? old?.account ?? null) : (old?.account ?? null);
  const set = { banks, account, code: old?.code ?? i.code, vatNo: old?.vatNo ?? i.vatNo };
  if (old) await tx.update(parties).set(set).where(eq(parties.id, old.id)); else await tx.insert(parties).values({ companyId, key, name: i.party!, ...set }).onConflictDoNothing();
}
/** "I have seen this difference and it is right." Nothing else opens by it. */
export async function accept(db: Db, companyId: number, id: number, which: string, who: string): Promise<void> {
  return inTurn(db, companyId, async (db) => {
    const i = (await moneyBook(db, companyId)).invoices.find((x) => x.id === id), f = i?.open.find((x) => tag(x) === which);
    if (!i || !f || HOLES.includes(f.key)) return;
    await db.transaction(async (tx) => { await tx.update(invoices).set({ accepted: [...i.accepted, which] }).where(mine(companyId, id)); await note(tx, companyId, who, "accepted", `${i.party ?? ""} ${i.number ?? id}: ${f.key}`); });
  });
}
export async function removeInvoice(db: Db, companyId: number, id: number, who: string): Promise<number | false> {
  return inTurn(db, companyId, async (db) => {
    const i = (await moneyBook(db, companyId)).invoices.find((x) => x.id === id);
    // A sales invoice with a number stays for good; it is taken back by a credit note.
    if (!i || i.way !== "in" || i.step === "yes" || i.paid) return false;
    return db.transaction(async (tx) => { const put = await throwInvoice(tx, companyId, id, who); await note(tx, companyId, who, "removed", `${i.party ?? ""} ${i.number ?? id}`); return put; });
  });
}

/* ---------- invoices we write ---------- */

export const ownOf = (c: typeof companies.$inferSelect): Own => ({ name: c.name, country: c.country, code: null, vatNo: null, address: null, town: null, zip: null, iban: null, bank: null, email: null, phone: null, ...c.own });
export const saveOwn = (db: Db, companyId: number, own: Partial<Omit<Own, "name" | "country">>) => db.update(companies).set({ own }).where(eq(companies.id, companyId));

export type SaleGroup = { key: string; buyer: string; loads: LoadForMoney[]; kg: number; net: number | null };
/** Loads with a buyer and a weight for which no invoice was written, put together by buyer. Loads that started before LADO wrote invoices can be left out by since. */
export function toInvoice(book: MoneyBook, since: string | null): SaleGroup[] {
  const done = new Set(book.invoices.filter((i) => i.way === "out" && i.step !== "no").flatMap((i) => i.lines.flatMap((l) => l.loadId ?? []))), by = new Map<string, SaleGroup>(), us = partyKey(book.company.name);
  for (const l of [...book.loads].reverse()) {
    if (done.has(l.id) || !l.receiver || !l.kg || partyKey(l.receiver) === us || l.agreed.sell === null || (since && (!l.date || l.date < since))) continue;
    const key = partyKey(l.receiver), g = by.get(key) ?? { key, buyer: l.receiver, loads: [], kg: 0, net: 0 }, w = weightOf(l, book.prefs.payBy)!;
    g.loads.push(l); g.kg += w; g.net = g.net === null ? null : g.net + times(w, l.agreed.sell); by.set(key, g);
  }
  return [...by.values()];
}
/** The next free number of our own invoices, so that none is missing and none comes twice. */
export async function freeNumber(tx: Db | Tx, companyId: number, year: string, last: string | null): Promise<string> {
  return nextNumber(last, year, (await tx.select({ number: invoices.number }).from(invoices).where(and(eq(invoices.companyId, companyId), eq(invoices.way, "out")))).map((r) => r.number));
}
const plus = (day: string, days: number) => new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
export async function writeSale(db: Db, companyId: number, loadIds: number[], who: string, words: (l: LoadForMoney) => string, day = today()): Promise<number | null> {
  return inTurn(db, companyId, async (db) => {
    const book = await moneyBook(db, companyId), group = toInvoice(book, null).map((g) => g.loads.filter((l) => loadIds.includes(l.id))).filter((l) => l.length);
    if (group.length !== 1 || group[0].length !== new Set(loadIds).size) return null;
    const buyer = group[0][0].receiver!, [card] = await db.select().from(parties).where(and(eq(parties.companyId, companyId), eq(parties.key, partyKey(buyer))));
    const rows = await db.select().from(loads).where(and(eq(loads.companyId, companyId), inArray(loads.id, loadIds))), byId = new Map(rows.map((r) => [r.id, r]));
    const lines = group[0].map((l): Line => { const r = byId.get(l.id)!, qty = weightOf(l, book.prefs.payBy)!, tax = taxOfSale({ us: book.company.country, buyerVat: card?.vatNo ?? null, from: r.fromCountry, to: r.toCountry, wasteCode: r.wasteCode, goods: true }); return { text: words(l), qty, unit: "t", price: l.agreed.sell, net: times(qty, l.agreed.sell!), rate: rateFor(tax, book.company.country, day), tax, loadId: l.id, account: null }; });
    const last = byId.get(group[0].at(-1)!.id)!;
    return insertSale(db, companyId, { party: buyer, code: card?.code ?? null, vatNo: card?.vatNo ?? null, address: card?.address ?? null, country: card?.vatNo?.slice(0, 2) ?? last.toCountry, kind: "goods", lines, date: day, due: plus(day, card?.days ?? 14) }, who);
  });
}
type Sale = Pick<InvoiceData, "party" | "code" | "vatNo" | "kind" | "lines" | "date" | "due"> & { country: string | null; address: string | null; creditOf?: number };
export async function insertSale(db: Db, companyId: number, s: Sale, who: string): Promise<number | null> {
  return inTurn(db, companyId, async (db) => {
    const prefs = await getPrefs(db, companyId);
    if (!s.date || (prefs.closedTo && s.date.slice(0, 7) <= prefs.closedTo)) return null;
    const asked = s.lines.flatMap((l) => l.loadId ?? []), own = new Set(asked.length ? (await db.select({ id: loads.id }).from(loads).where(and(eq(loads.companyId, companyId), inArray(loads.id, asked)))).map((l) => l.id) : []);
    s = { ...s, lines: s.lines.map((l) => ({ ...l, loadId: l.loadId && own.has(l.loadId) ? l.loadId : null })) };
    return db.transaction(async (tx) => {
      // Two people writing at once must not get one number.
      await tx.select({ id: companies.id }).from(companies).where(eq(companies.id, companyId)).for("no key update");
      const number = await freeNumber(tx, companyId, s.date!.slice(0, 4), prefs.lastNo), { lines, creditOf, ...head } = s;
      const [row] = await tx.insert(invoices).values({ ...head, ...sumUp(lines), companyId, way: "out", number, reference: makeReference(number), source: "lado", step: "yes", saidBy: who, saidAt: sql`now()`, creditOf: creditOf ?? null }).returning({ id: invoices.id });
      await putLines(tx, row.id, lines);
      await note(tx, companyId, who, creditOf ? "credit" : "wrote", `${s.party ?? ""} ${number}`);
      return row.id;
    });
  });
}
/** Takes a sales invoice back in full. The loads can be put on a new one. */
export async function creditSale(db: Db, companyId: number, id: number, who: string, day = today()): Promise<number | null> {
  return inTurn(db, companyId, async (db) => {
    const i = (await moneyBook(db, companyId)).invoices.find((x) => x.id === id);
    if (!i || i.way !== "out" || (i.total ?? 0) <= 0) return null;
    const [old] = await db.select({ id: invoices.id }).from(invoices).where(and(eq(invoices.companyId, companyId), eq(invoices.creditOf, id)));
    if (old) return old.id;
    const made = await insertSale(db, companyId, { party: i.party, code: i.code, vatNo: i.vatNo, address: i.address, country: i.country, kind: i.kind, date: day, due: day, creditOf: id, lines: i.lines.map((l) => ({ ...l, qty: l.qty === null ? null : -l.qty, net: -l.net, loadId: null })) }, who);
    if (made) await db.update(invoiceLines).set({ loadId: null }).where(eq(invoiceLines.invoiceId, id));
    return made;
  });
}

/* ---------- bank ---------- */

/** What can go into a payment file: a yes, something left to pay, a good account, euros, and not in a file already. */
export const payable = (book: MoneyBook) => book.invoices.filter((i) => i.way === "in" && i.step === "yes" && leftOf(i) > 0 && i.currency === "EUR" && !i.orderedAt);
export async function orderPayments(db: Db, companyId: number, ids: number[], day: string, who: string): Promise<{ name: string; file: string; ids: number[] } | "iban" | "none"> {
  return inTurn(db, companyId, async (db) => {
    const book = await moneyBook(db, companyId), own = ownOf(book.company), iban = cleanIban(own.iban), list = payable(book).filter((i) => ids.includes(i.id) && cleanIban(i.iban));
    if (!iban) return "iban";
    if (!list.length || !/^\d{4}-\d\d-\d\d$/.test(day) || day < today()) return "none";
    const at = new Date().toISOString().slice(0, 19), file = paymentFile({ name: own.name, iban }, list.map((i) => ({ id: i.id, to: i.party!, iban: cleanIban(i.iban)!, amount: leftOf(i), reference: i.reference, text: `Invoice ${i.number ?? ""}`.trim() })), day, at);
    await db.transaction(async (tx) => {
      const put = await tx.update(invoices).set({ orderedAt: sql`now()` }).where(and(eq(invoices.companyId, companyId), inArray(invoices.id, list.map((i) => i.id)), isNull(invoices.orderedAt))).returning({ id: invoices.id });
      // Somebody else has just made a file with one of them. Paying twice is worse than trying again.
      if (put.length !== list.length) throw new Error("already in a payment file");
      await note(tx, companyId, who, "payment", list.map((i) => `${i.party} ${i.number}`).join(", "));
    });
    return { name: `lado-payments-${day}.xml`, file, ids: list.map((i) => i.id) };
  });
}
/** The bank did not take the file, or it was thrown away. */
export const unorder = async (db: Db, companyId: number, id: number, who: string) => { const [i] = await db.update(invoices).set({ orderedAt: null }).where(and(mine(companyId, id), sql`${invoices.orderedAt} is not null`)).returning(); if (i) await note(db, companyId, who, "unpaid", `${i.party ?? ""} ${i.number ?? ""}`); };

export type Row = typeof bankRows.$inferSelect & { pays: { invoiceId: number; amount: number }[]; left: number; maybe: number[] };
export const openInvoices = (book: MoneyBook): OpenInvoice[] => book.invoices.filter((i) => i.step === "yes" && leftOf(i) > 0).map((i) => ({ id: i.id, way: i.way, number: i.number, party: i.party, iban: i.iban, reference: i.reference, left: leftOf(i) }));
export async function listRows(db: Db, companyId: number, book: MoneyBook): Promise<Row[]> {
  const [rows, paid] = await Promise.all([db.select().from(bankRows).where(eq(bankRows.companyId, companyId)).orderBy(desc(bankRows.date), desc(bankRows.id)), db.select().from(pays).where(eq(pays.companyId, companyId))]);
  const by = new Map<number, Row["pays"]>(); for (const p of paid) by.set(p.rowId, [...(by.get(p.rowId) ?? []), { invoiceId: p.invoiceId, amount: p.amount }]);
  const open = openInvoices(book);
  return rows.map((r) => { const mine = by.get(r.id) ?? [], left = Math.abs(r.amount) - mine.reduce((n, p) => n + p.amount, 0), f = left && !r.account ? fit({ ...r, amount: Math.sign(r.amount) * left }, open) : { maybe: [] }; return { ...r, pays: mine, left: r.account ? 0 : left, maybe: "sure" in f ? f.sure.map((x) => x.id) : f.maybe }; });
}
export type StatementCounts = { added: number; known: number; matched: number; ask: number };
/** Puts a statement in. The same row twice is one row. What a number explains is settled at once; the rest waits for a person. */
export async function takeStatement(db: Db, companyId: number, rows: BankRow[], who: string): Promise<StatementCounts> {
  return inTurn(db, companyId, async (db) => {
    const prefs = await getPrefs(db, companyId), fresh = rows.filter((r) => !prefs.closedTo || r.date.slice(0, 7) > prefs.closedTo);
    const put = fresh.length ? await db.insert(bankRows).values(fresh.map((r) => ({ ...r, companyId }))).onConflictDoNothing().returning() : [];
    // A payment to somebody whose rows always went to one account goes there again: the bank fee, the rent.
    const old = await db.select({ party: bankRows.party, text: bankRows.text, account: bankRows.account }).from(bankRows).where(and(eq(bankRows.companyId, companyId), sql`${bankRows.account} is not null`));
    const habit = (r: BankRow) => { const same = old.filter((o) => (r.party && o.party ? partyKey(o.party) === partyKey(r.party) : !r.party && !o.party && plain(o.text).replace(/\d+/g, "") === plain(r.text).replace(/\d+/g, ""))), kinds = new Set(same.map((o) => o.account)); return same.length >= 2 && kinds.size === 1 ? same[0].account : null; };
    let matched = 0;
    for (const r of put.sort((a, b) => a.date.localeCompare(b.date))) {
      const f = fit(r, openInvoices(await moneyBook(db, companyId)));
      if ("sure" in f) { await db.insert(pays).values(f.sure.map((x) => ({ companyId, rowId: r.id, invoiceId: x.id, amount: x.amount }))); matched++; continue; }
      const account = f.maybe.length ? null : habit(r);
      if (account) { await db.update(bankRows).set({ account }).where(eq(bankRows.id, r.id)); matched++; }
    }
    if (put.length) await note(db, companyId, who, "statement", `${put.length}`);
    return { added: put.length, known: rows.length - put.length, matched, ask: put.length - matched };
  });
}
const closedDay = async (db: Db, companyId: number, date: string) => { const p = await getPrefs(db, companyId); return !!p.closedTo && date.slice(0, 7) <= p.closedTo; };
/** This payment was for this invoice. */
export async function payFor(db: Db, companyId: number, rowId: number, invoiceId: number, who: string): Promise<boolean> {
  return inTurn(db, companyId, async (db) => {
    const book = await moneyBook(db, companyId), row = (await listRows(db, companyId, book)).find((r) => r.id === rowId), inv = book.invoices.find((i) => i.id === invoiceId);
    if (!row || !inv || inv.step !== "yes" || row.left <= 0 || (inv.way === "out") !== row.amount > 0 || leftOf(inv) <= 0 || (await closedDay(db, companyId, row.date))) return false;
    await db.insert(pays).values({ companyId, rowId, invoiceId, amount: Math.min(row.left, leftOf(inv)) }).onConflictDoNothing();
    await note(db, companyId, who, "paid", `${inv.party ?? ""} ${inv.number ?? ""}`);
    return true;
  });
}
export async function rowAccount(db: Db, companyId: number, rowId: number, account: string | null): Promise<boolean> {
  return inTurn(db, companyId, async (db) => {
    const chart = await chartOf(db, companyId), [r] = await db.select().from(bankRows).where(and(eq(bankRows.id, rowId), eq(bankRows.companyId, companyId)));
    if (!r || (account !== null && !chart.some((a) => a.code === account)) || (await closedDay(db, companyId, r.date))) return false;
    await db.update(bankRows).set({ account }).where(eq(bankRows.id, rowId));
    return true;
  });
}
/** Takes everything back that was said about a payment. */
export async function freeRow(db: Db, companyId: number, rowId: number, who: string): Promise<boolean> {
  return inTurn(db, companyId, async (db) => {
    const [r] = await db.select().from(bankRows).where(and(eq(bankRows.id, rowId), eq(bankRows.companyId, companyId)));
    if (!r || (await closedDay(db, companyId, r.date))) return false;
    await db.transaction(async (tx) => { await tx.delete(pays).where(and(eq(pays.rowId, rowId), eq(pays.companyId, companyId))); await tx.update(bankRows).set({ account: null }).where(eq(bankRows.id, rowId)); await note(tx, companyId, who, "freed", `${r.party ?? ""} ${r.date}`); });
    return true;
  });
}
export { endToEnd };

/* ---------- books ---------- */

export const chartOf = async (db: Db, companyId: number): Promise<Account[]> => { const own = (await getPrefs(db, companyId)).chart; return [...CHART.filter((a) => !own.some((o) => o.code === a.code)), ...own].sort((a, b) => a.code.localeCompare(b.code)); };
export const listHand = (db: Db, companyId: number) => db.select().from(handEntries).where(eq(handEntries.companyId, companyId)).orderBy(desc(handEntries.date), desc(handEntries.id));
/** Every entry of the company, by day. Only invoices with a yes are in the books. */
export async function entries(db: Db, companyId: number, book: MoneyBook): Promise<Entry[]> {
  const [rows, hand, cards] = await Promise.all([listRows(db, companyId, book), listHand(db, companyId), db.select({ key: parties.key, account: parties.account }).from(parties).where(eq(parties.companyId, companyId))]);
  const usual = new Map(cards.map((c) => [c.key, c.account])), way = new Map(book.invoices.map((i) => [i.id, i.way]));
  return [
    ...book.invoices.filter((i) => i.step === "yes" && i.date).map((i) => entryOfInvoice({ ...i, usual: i.party ? usual.get(partyKey(i.party)) : null }, book.company.country)),
    ...rows.map((r) => entryOfRow({ ...r, pays: r.pays.map((p) => ({ way: way.get(p.invoiceId)!, amount: p.amount })) })),
    ...hand.map((h): Entry => ({ key: `H${h.id}`, date: h.date, text: h.text, moves: h.moves, from: { kind: "hand", id: h.id } })),
  ].sort((a, b) => a.date.localeCompare(b.date) || a.key.localeCompare(b.key));
}
export async function addHand(db: Db, companyId: number, e: { date: string; text: string; moves: Move[] }, who: string): Promise<"date" | "closed" | "balance" | null> {
  return inTurn(db, companyId, async (db) => {
    const chart = await chartOf(db, companyId);
    if (!/^\d{4}-\d\d-\d\d$/.test(e.date) || Number.isNaN(Date.parse(e.date))) return "date";
    if (await closedDay(db, companyId, e.date)) return "closed";
    if (!balanced(e.moves) || e.moves.some((m) => !Number.isSafeInteger(m.debit + m.credit) || !chart.some((a) => a.code === m.account))) return "balance";
    await db.insert(handEntries).values({ companyId, date: e.date, text: e.text.trim().slice(0, 200), moves: e.moves, by: who });
    await note(db, companyId, who, "entry", e.text);
    return null;
  });
}
export async function removeHand(db: Db, companyId: number, id: number, who: string): Promise<boolean> {
  return inTurn(db, companyId, async (db) => {
    const [h] = await db.select().from(handEntries).where(and(eq(handEntries.id, id), eq(handEntries.companyId, companyId)));
    if (!h || (await closedDay(db, companyId, h.date))) return false;
    await db.delete(handEntries).where(eq(handEntries.id, id)); await note(db, companyId, who, "entryRemoved", `${h.date} ${h.text}`);
    return true;
  });
}
export async function addAccount(db: Db, companyId: number, a: { code: string; name: string; kind: Account["kind"] }): Promise<boolean> {
  const chart = await chartOf(db, companyId), code = a.code.trim(), name = a.name.trim().slice(0, 80);
  if (!/^\d{3,8}$/.test(code) || !name || chart.some((x) => x.code === code) || !["asset", "debt", "own", "income", "cost"].includes(a.kind)) return false;
  await savePrefs(db, companyId, { chart: [...(await getPrefs(db, companyId)).chart, { code, kind: a.kind, en: name, ru: name, et: name }] });
  return true;
}

/** The numbers our accounts have in another accounting program. Only the given ones change; an empty one takes ours again. Answers with the ones that cannot be a number of an account. */
export async function saveTheirs(db: Db, companyId: number, typed: Record<string, string>): Promise<string[]> {
  const known = new Set((await chartOf(db, companyId)).map((a) => a.code)), some = Object.entries(typed).filter(([code]) => known.has(code)).map(([code, v]) => [code, v.trim()] as const), bad = some.filter(([, v]) => v && !/^[\p{L}\d][\p{L}\d ._/-]{0,19}$/u.test(v)).map(([code]) => code);
  if (bad.length) return bad;
  await savePrefs(db, companyId, { theirs: Object.fromEntries(Object.entries({ ...(await getPrefs(db, companyId)).theirs, ...Object.fromEntries(some) }).filter(([, v]) => v)) });
  return [];
}

export const monthAfter = (m: string) => { const [y, n] = m.split("-").map(Number); return n === 12 ? `${y + 1}-01` : `${y}-${String(n + 1).padStart(2, "0")}`; };
/** What still has to be done before a month can be closed. */
export function before(book: MoneyBook, rows: Row[], month: string, first: string | null): Before[] {
  const inMonth = (d: string | null) => !!d && d.slice(0, 7) <= month && (!book.prefs.closedTo || d.slice(0, 7) > book.prefs.closedTo);
  return [
    { key: "last", n: book.prefs.closedTo ? (monthAfter(book.prefs.closedTo) === month ? 0 : 1) : first && first < month ? 1 : 0 },
    { key: "invoices", n: book.invoices.filter((i) => i.step === "wait" && (inMonth(i.date) || !i.date)).length },
    { key: "rows", n: rows.filter((r) => inMonth(r.date) && r.left > 0).length },
    { key: "loads", n: toInvoice(book, null).reduce((n, g) => n + g.loads.filter((l) => inMonth(l.date)).length, 0) },
  ];
}
export async function closeMonth(db: Db, companyId: number, month: string, who: string): Promise<boolean> {
  return inTurn(db, companyId, async (db) => {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || month >= today().slice(0, 7)) return false; // a month is closed when it is over
    const book = await moneyBook(db, companyId), rows = await listRows(db, companyId, book), all = await entries(db, companyId, book);
    if (before(book, rows, month, all[0]?.date.slice(0, 7) ?? null).some((b) => b.n > 0 && b.key !== "loads")) return false;
    await savePrefs(db, companyId, { closedTo: month }); await note(db, companyId, who, "closed", month);
    return true;
  });
}
/** Only the last closed month can be opened again, and that is written down. */
export async function openMonth(db: Db, companyId: number, who: string): Promise<void> {
  return inTurn(db, companyId, async (db) => {
    const { closedTo } = await getPrefs(db, companyId);
    if (!closedTo) return;
    const [y, m] = closedTo.split("-").map(Number), prev = m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
    const [earlier] = await db.select({ id: moneyLog.id }).from(moneyLog).where(and(eq(moneyLog.companyId, companyId), eq(moneyLog.what, "closed"), eq(moneyLog.about, prev)));
    await savePrefs(db, companyId, { closedTo: earlier ? prev : null }); await note(db, companyId, who, "opened", closedTo);
  });
}
