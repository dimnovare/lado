// The only place where LADO talks to the reading service, and the only place that knows its key.

import { eq, gte, sql } from "drizzle-orm";
import { guessInvoice } from "@/core/einvoice";
import { emptyInvoice } from "@/core/invoice";
import { MAX_READS, MODEL, question, understand, type Trouble } from "@/core/reader";
import { taxOf } from "@/core/money";
import { usualRate } from "@/core/vat";
import { countryOf, takeInvoice } from "./money";
import type { Db } from "./open";
import { getPaper, getPaperFile, getPrefs, papersToRead, saveReading } from "./papers";
import { companies, reads } from "./schema";

const WAIT = 90_000;
const HOSTS = /^https:\/\/((eu|us)\.)?api\.openai\.com\/v1$/;
/** The address may be the common one or the European one. Anything else is not where papers may go. A test on this computer may stand in for it. */
const address = () => { const a = (process.env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, ""); return HOSTS.test(a) || (process.env.LADO_TEST === "1" && /^http:\/\/localhost:\d+/.test(a)) ? a : null; };
export const readerReady = () => !!process.env.OPENAI_API_KEY && address() !== null;
export const readerInEurope = () => address()?.startsWith("https://eu.") ?? false;

type Fetch = typeof fetch;
export async function askService(material: { name: string; type: string; bytes: Uint8Array }, go: Fetch = fetch): Promise<ReturnType<typeof understand> | Trouble> {
  const at = address(), key = process.env.OPENAI_API_KEY;
  if (!at || !key) return "key";
  try {
    const res = await go(`${at}/responses`, { method: "POST", redirect: "error", headers: { authorization: `Bearer ${key}`, "content-type": "application/json" }, body: JSON.stringify(question(material, process.env.OPENAI_MODEL || MODEL)), signal: AbortSignal.timeout(WAIT) });
    if (res.status === 401 || res.status === 403) return "key";
    if (res.status === 429 || res.status >= 500) return "busy";
    return res.ok ? (understand(await res.json()) ?? "unclear") : "unclear";
  } catch {
    return "noAnswer";
  }
}

/** How many papers one company may have read in a day: online what stands with the company, on this computer the common limit. */
export const readsFor = (company: { readsADay: number }) => (process.env.DATABASE_URL ? company.readsADay : MAX_READS);

/** Counts one question to the service, and says no when the company or all companies together have had enough today. The rows stay: they show how much was read in a month. */
export async function mayRead(db: Db, companyId: number, paperId: number | null): Promise<boolean> {
  const all = Number(process.env.LADO_READS_A_DAY) || 1000;
  const [{ id }] = await db.insert(reads).values({ companyId, paperId }).returning({ id: reads.id });
  const [[c], [n]] = await Promise.all([
    db.select({ most: companies.readsADay }).from(companies).where(eq(companies.id, companyId)),
    db.select({ all: sql<number>`count(*)::int`, own: sql<number>`count(*) filter (where ${reads.companyId} = ${companyId})::int` }).from(reads).where(gte(reads.createdAt, sql`date_trunc('day', now())`)),
  ]);
  if (n.all <= all && n.own <= readsFor({ readsADay: c.most })) return true;
  await db.delete(reads).where(eq(reads.id, id));
  return false;
}
/** Reads one paper, if the company has agreed to it. */
export async function readPaper(db: Db, companyId: number, id: number, go?: Fetch): Promise<void> {
  const [prefs, paper] = await Promise.all([getPrefs(db, companyId), getPaper(db, companyId, id)]);
  if (!paper || !prefs.reader) return;
  const file = await getPaperFile(db, companyId, id);
  if (!file) return;
  if (!(await mayRead(db, companyId, id))) return saveReading(db, companyId, id, "limit");
  const got = (await askService(file, go)) ?? "unclear";
  await saveReading(db, companyId, id, got);
  // An invoice goes on to the invoices. A paper a person has already put to a load stays there.
  if (typeof got !== "string" && got.invoice && prefs.parts.includes("invoices") && !(paper.settled && !paper.alone)) await takeInvoice(db, companyId, got.invoice, { source: "service", paperId: id, words: paper.words });
}

/** Without the service: what the words of a PDF say by themselves. Every value waits for a person's eyes. Returns the invoice, if it became one. */
export async function fromWords(db: Db, companyId: number, id: number): Promise<number | null> {
  const [prefs, paper] = await Promise.all([getPrefs(db, companyId), getPaper(db, companyId, id)]);
  if (!paper || paper.kind !== "invoice" || !paper.words.trim() || !prefs.parts.includes("invoices") || (prefs.reader && readerReady())) return null;
  const g = guessInvoice(paper.words), country = await countryOf(db, companyId), rate = usualRate(country, g.date ?? "");
  // The net sum follows from the total only when the home rate explains it to the cent; otherwise a person types it.
  const net = g.total && rate ? Math.round(g.total / (1 + rate / 100)) : null, fits = net !== null && net + taxOf(net, rate) === g.total && paper.words.replace(/[\s\u00a0.,]/g, "").includes(String(net));
  return takeInvoice(db, companyId, { ...emptyInvoice(), ...g, ...(fits && { net, vat: g.total! - net! }) }, { source: "words", paperId: id, words: paper.words });
}

/** Everything new that has not been read, a few at a time. */
export async function readWaiting(db: Db, companyId: number, go?: Fetch): Promise<void> {
  const prefs = await getPrefs(db, companyId);
  if (!readerReady() || !prefs.reader) return;
  const ids = await papersToRead(db, companyId, prefs.readerSince);
  await Promise.all([0, 1, 2].map(async () => { for (let id = ids.shift(); id; id = ids.shift()) await readPaper(db, companyId, id, go); }));
}
