// Papers of loads: photos, scans, PDFs and letters. A paper finds its load by a number; when it cannot, a person is asked.

import { createHash } from "node:crypto";
import { and, asc, desc, eq, gte, inArray, isNotNull, isNull, notExists, or, sql } from "drizzle-orm";
import { byScales } from "@/core/check";
import { FIELD_KEYS, type FieldKey, type LoadValues } from "@/core/fields";
import { certain, differences, kindOf, mayShowPrices, type Found, type PaperKind } from "@/core/paper";
import type { Part } from "@/core/people";
import type { Trouble } from "@/core/reader";
import type { Db } from "./open";
import { invoices, loads, paperFiles, papers, prefs } from "./schema";
import { addLoad, saveLoad } from "./work";

export type Paper = typeof papers.$inferSelect;
const mine = (companyId: number, id: number) => and(eq(papers.id, id), eq(papers.companyId, companyId));
const MAX_WORDS = 20_000;

/** What somebody who only looks at loads may open. An invoice shows prices, and a paper nobody could name may be an invoice, so both stay closed. So does a note with prices or the word invoice on it. */
const LOOKED_AT: PaperKind[] = ["note", "annex", "ticket"];
const seen = (db: Db, all: boolean) => (all ? undefined : and(inArray(papers.kind, LOOKED_AT), notExists(db.select({ id: invoices.id }).from(invoices).where(eq(invoices.paperId, papers.id)))));
const unpriced = (all: boolean, list: Paper[]) => (all ? list : list.filter((p) => !mayShowPrices(p.name, p.words, ...Object.values(p.found?.values ?? {}).map((v) => v.quote ?? ""))));

/** all: false for a person who may not see money. Pages ask through src/app/session.ts, which knows who is asking. */
export const listPapers = async (db: Db, companyId: number, all = true): Promise<Paper[]> => unpriced(all, await db.select().from(papers).where(and(eq(papers.companyId, companyId), seen(db, all))).orderBy(desc(papers.id)));
export const papersToSettle = async (db: Db, companyId: number, all = true): Promise<Paper[]> => unpriced(all, await db.select().from(papers).where(and(eq(papers.companyId, companyId), eq(papers.settled, false), seen(db, all))).orderBy(asc(papers.id)));
export const papersOf = async (db: Db, companyId: number, loadId: number, all = true): Promise<Paper[]> => unpriced(all, await db.select().from(papers).where(and(eq(papers.companyId, companyId), eq(papers.loadId, loadId), seen(db, all))).orderBy(asc(papers.id)));
export const getPaper = async (db: Db, companyId: number, id: number, all = true): Promise<Paper | null> => unpriced(all, await db.select().from(papers).where(and(mine(companyId, id), seen(db, all))))[0] ?? null;
export const getPaperFile = async (db: Db, companyId: number, id: number): Promise<{ name: string; type: string; bytes: Uint8Array } | null> =>
  (await db.select({ name: papers.name, type: papers.type, bytes: paperFiles.bytes }).from(papers).innerJoin(paperFiles, eq(paperFiles.paperId, papers.id)).where(mine(companyId, id)))[0] ?? null;

/** The weight of the waste follows from the scales, also on a paper that names only the full and the empty truck. */
function withNet(found: Found | null): Found | null {
  const v = found?.values;
  if (!v?.gross || !v.tare || v.kg) return found;
  const net = byScales({ gross: Number(v.gross.value), tare: Number(v.tare.value) } as LoadValues);
  return net === null ? found : { ...found!, values: { ...v, kg: { value: String(net), quote: `${v.gross.quote} - ${v.tare.quote}`, sure: v.gross.sure && v.tare.sure } } };
}

/** Which load, and is there still something to ask? A paper nobody has read is settled as soon as its load is certain. */
async function place(db: Db, companyId: number, p: Pick<Paper, "name" | "words" | "found" | "loadId" | "alone">): Promise<Pick<Paper, "loadId" | "alone" | "settled">> {
  const all = await db.select().from(loads).where(eq(loads.companyId, companyId));
  const load = p.loadId ? all.find((l) => l.id === p.loadId) : certain(`${p.name}\n${p.words}`, p.found, all);
  return { loadId: load?.id ?? null, alone: p.loadId ? p.alone : !!load, settled: !!load && differences(p.found, load).length === 0 };
}

export type NewPaper = { name: string; type: string; bytes: Uint8Array; words?: string; found?: Found | null; kind?: PaperKind; loadId?: number | null };
/** again: the same file is here already, so nothing was added. */
export async function addPaper(db: Db, companyId: number, p: NewPaper): Promise<{ id: number; loadId: number | null; settled: boolean; again: boolean }> {
  const hash = createHash("sha256").update(p.bytes).digest("hex"), words = (p.words ?? "").slice(0, MAX_WORDS), name = p.name.slice(0, 200), found = withNet(p.found ?? null);
  const [old] = await db.select().from(papers).where(and(eq(papers.companyId, companyId), eq(papers.hash, hash)));
  if (old) return { id: old.id, loadId: old.loadId, settled: old.settled, again: true };
  // A load of another company is not a load for this paper.
  const [own] = p.loadId ? await db.select({ id: loads.id }).from(loads).where(and(eq(loads.id, p.loadId), eq(loads.companyId, companyId))) : [];
  const at = await place(db, companyId, { name, words, found, loadId: own?.id ?? null, alone: false });
  return db.transaction(async (tx) => {
    const [row] = await tx.insert(papers).values({ companyId, name, type: p.type, size: p.bytes.length, hash, words, found, kind: p.kind ?? kindOf(name, words), ...at }).onConflictDoNothing().returning({ id: papers.id });
    if (!row) { const [was] = await tx.select().from(papers).where(and(eq(papers.companyId, companyId), eq(papers.hash, hash))); return { id: was.id, loadId: was.loadId, settled: was.settled, again: true }; }
    await tx.insert(paperFiles).values({ paperId: row.id, bytes: p.bytes });
    return { id: row.id, loadId: at.loadId, settled: at.settled, again: false };
  });
}

/** What the reading service found, or why it could not. A paper a person has answered about meanwhile stays answered. */
export async function saveReading(db: Db, companyId: number, id: number, r: { kind: PaperKind; found: Found } | Trouble) {
  const p = await getPaper(db, companyId, id);
  if (!p) return;
  if (typeof r === "string") { await db.update(papers).set({ trouble: r, readAt: sql`now()` }).where(mine(companyId, id)); return; }
  const found = withNet(r.found);
  await db.update(papers).set({ found, kind: r.kind === "other" ? p.kind : r.kind, trouble: null, readAt: sql`now()`, ...(p.settled && !p.alone ? {} : await place(db, companyId, { ...p, found })) }).where(mine(companyId, id));
}

/** Not read yet, and nobody has answered about them. A paper LADO put to its load by the number is read too, so that a wrong weight comes out, but only if it came after the reader was switched on. */
export const papersToRead = async (db: Db, companyId: number, since: string | null): Promise<number[]> =>
  (await db.select({ id: papers.id }).from(papers).where(and(eq(papers.companyId, companyId), isNull(papers.found), isNull(papers.readAt), or(eq(papers.settled, false), since ? and(eq(papers.alone, true), gte(papers.createdAt, since)) : undefined))).orderBy(asc(papers.id))).map((p) => p.id);

/** A person said which load this is and which values are right. Returns the fields that could not be understood; then nothing is saved. */
export async function settlePaper(db: Db, companyId: number, id: number, to: number | "new", typed: Partial<Record<FieldKey, string>>, kind?: PaperKind, who: string | null = null): Promise<{ loadId: number } | { bad: FieldKey[] } | null> {
  const p = await getPaper(db, companyId, id);
  if (!p) return null;
  let loadId = to;
  if (loadId === "new") {
    const r = await addLoad(db, companyId, typed, "paper");
    if ("bad" in r) return r;
    loadId = r.id;
  } else {
    const bad = await saveLoad(db, companyId, loadId, typed, "paper", who);
    if (bad === null) return null;
    if (bad.length) return { bad };
  }
  await db.update(papers).set({ loadId, settled: true, alone: false, ...(kind && { kind }) }).where(mine(companyId, id));
  return { loadId };
}

/** "This is not its load." The paper waits for an answer again. */
export const freePaper = (db: Db, companyId: number, id: number) => db.update(papers).set({ loadId: null, settled: false, alone: false }).where(mine(companyId, id));

/** A new load may be the one a paper has been waiting for. */
export async function placeWaiting(db: Db, companyId: number): Promise<number> {
  let n = 0;
  for (const p of await papersToSettle(db, companyId)) {
    if (p.loadId) continue;
    const at = await place(db, companyId, p);
    if (at.loadId) { await db.update(papers).set(at).where(mine(companyId, p.id)); n++; }
  }
  return n;
}

/* ---------- what the company has switched on ---------- */

export type Prefs = Omit<typeof prefs.$inferSelect, "companyId">;
export const getPrefs = async (db: Db, companyId: number): Promise<Prefs> => {
  const [row] = await db.select().from(prefs).where(eq(prefs.companyId, companyId));
  return { reader: row?.reader ?? false, readerSince: row?.readerSince ?? null, work: row?.work ?? [], uses: row?.uses ?? [], parts: row?.parts ?? [], payBy: row?.payBy ?? "sent", slack: row?.slack ?? 50, slackPct: row?.slackPct ?? 0, auto: row?.auto ?? 0, closedTo: row?.closedTo ?? null, chart: row?.chart ?? [], lastNo: row?.lastNo ?? null };
};
export const savePrefs = (db: Db, companyId: number, set: { reader?: boolean; work?: string[]; uses?: string[]; parts?: Part[] } & Partial<Pick<Prefs, "payBy" | "slack" | "slackPct" | "auto" | "closedTo" | "chart" | "lastNo">>) => {
  const all = { ...set, ...(set.reader !== undefined && { readerSince: set.reader ? sql`now()` : null }) };
  return db.insert(prefs).values({ companyId, ...all }).onConflictDoUpdate({ target: prefs.companyId, set: all });
};

/** Values of a load as the paper has them, for a new load. */
export const valuesOn = (found: Found | null) => Object.fromEntries(FIELD_KEYS.flatMap((f) => (found?.values[f] ? [[f, found.values[f].value]] : []))) as Partial<Record<FieldKey, string>>;
