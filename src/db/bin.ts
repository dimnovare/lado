// The bin. What is thrown away leaves its table at once, so no page, no count and no program sees it any more,
// and waits here as it was for thirty days. A person can put it back.

import { and, desc, eq, inArray, isNull, lt, sql } from "drizzle-orm";
import type { Db } from "./open";
import { bin, invoiceLines, invoices, loads, moneyLog, paperFiles, papers } from "./schema";

export const BIN_DAYS = 30;
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
type PaperRow = { paper: typeof papers.$inferSelect; invoices: number[] };
type InvoiceRow = { invoice: typeof invoices.$inferSelect; lines: Omit<typeof invoiceLines.$inferSelect, "id" | "invoiceId">[] };

/** What has waited long enough goes for good. Done whenever somebody uses the bin. */
const empty = (db: Db | Tx, companyId: number) => db.delete(bin).where(and(eq(bin.companyId, companyId), lt(bin.at, sql`now() - make_interval(days => ${BIN_DAYS})`)));

export async function throwPaper(db: Db, companyId: number, id: number, who: string): Promise<number | false> {
  return db.transaction(async (tx) => {
    const [paper] = await tx.select().from(papers).where(and(eq(papers.id, id), eq(papers.companyId, companyId))).for("update");
    if (!paper) return false;
    const [file] = await tx.select().from(paperFiles).where(eq(paperFiles.paperId, id)), of = await tx.select({ id: invoices.id }).from(invoices).where(and(eq(invoices.companyId, companyId), eq(invoices.paperId, id)));
    await empty(tx, companyId);
    const [put] = await tx.insert(bin).values({ companyId, what: "paper", name: paper.name, who, row: { paper, invoices: of.map((i) => i.id) } satisfies PaperRow, bytes: file?.bytes ?? null }).returning({ id: bin.id });
    await tx.delete(papers).where(eq(papers.id, id));
    return put.id;
  });
}
/** Inside the turn of the company, after it is sure that this invoice may go. Returns its place in the bin. */
export async function throwInvoice(tx: Tx, companyId: number, id: number, who: string): Promise<number | false> {
  const [invoice] = await tx.select().from(invoices).where(and(eq(invoices.id, id), eq(invoices.companyId, companyId)));
  if (!invoice) return false;
  const lines = (await tx.select().from(invoiceLines).where(eq(invoiceLines.invoiceId, id)).orderBy(invoiceLines.no)).map(({ id: _, invoiceId: __, ...l }) => l);
  await empty(tx, companyId);
  const [put] = await tx.insert(bin).values({ companyId, what: "invoice", name: [invoice.party, invoice.number].filter(Boolean).join(", ") || String(id), who, row: { invoice, lines } satisfies InvoiceRow }).returning({ id: bin.id });
  await tx.delete(invoices).where(eq(invoices.id, id));
  return put.id;
}

export type Binned = { id: number; what: "paper" | "invoice"; name: string; who: string; at: string };
export async function listBin(db: Db, companyId: number, what: Binned["what"][]): Promise<Binned[]> {
  if (!what.length) return [];
  await empty(db, companyId);
  return db.select({ id: bin.id, what: bin.what, name: bin.name, who: bin.who, at: bin.at }).from(bin).where(and(eq(bin.companyId, companyId), inArray(bin.what, what))).orderBy(desc(bin.id));
}

/** Returns where it is again. "there": the same paper was given a second time meanwhile, so nothing is missing. */
export async function putBack(db: Db, companyId: number, id: number, what: Binned["what"][], who: string): Promise<{ what: Binned["what"]; id: number } | "there" | null> {
  return db.transaction(async (tx) => {
    const [b] = await tx.select().from(bin).where(and(eq(bin.id, id), eq(bin.companyId, companyId))).for("update");
    if (!b || !what.includes(b.what)) return null;
    // A load that is gone meanwhile is left out; the rest comes back as it was.
    const live = async (ids: (number | null)[]) => { const some = ids.filter((n): n is number => !!n); return new Set(some.length ? (await tx.select({ id: loads.id }).from(loads).where(and(eq(loads.companyId, companyId), inArray(loads.id, some)))).map((l) => l.id) : []); };
    let back: number;
    if (b.what === "paper") {
      const { paper, invoices: of } = b.row as PaperRow, on = !paper.loadId || (await live([paper.loadId])).has(paper.loadId);
      const [row] = await tx.insert(papers).values({ ...paper, ...(!on && { loadId: null, settled: false }) }).onConflictDoNothing().returning({ id: papers.id });
      if (!row) { await tx.delete(bin).where(eq(bin.id, id)); return "there"; }
      if (b.bytes) await tx.insert(paperFiles).values({ paperId: row.id, bytes: b.bytes });
      if (of.length) await tx.update(invoices).set({ paperId: row.id }).where(and(eq(invoices.companyId, companyId), inArray(invoices.id, of), isNull(invoices.paperId)));
      back = row.id;
    } else {
      const { invoice, lines } = b.row as InvoiceRow, own = await live(lines.map((l) => l.loadId));
      const paper = invoice.paperId && (await tx.select({ id: papers.id }).from(papers).where(and(eq(papers.companyId, companyId), eq(papers.id, invoice.paperId))))[0];
      const first = invoice.creditOf && (await tx.select({ id: invoices.id }).from(invoices).where(and(eq(invoices.companyId, companyId), eq(invoices.id, invoice.creditOf))))[0];
      const [row] = await tx.insert(invoices).values({ ...invoice, paperId: paper ? invoice.paperId : null, creditOf: first ? invoice.creditOf : null }).returning({ id: invoices.id });
      if (lines.length) await tx.insert(invoiceLines).values(lines.map((l) => ({ ...l, invoiceId: row.id, loadId: l.loadId && own.has(l.loadId) ? l.loadId : null })));
      await tx.insert(moneyLog).values({ companyId, who, what: "restored", about: b.name.slice(0, 500) });
      back = row.id;
    }
    await tx.delete(bin).where(eq(bin.id, id));
    return { what: b.what, id: back };
  });
}
