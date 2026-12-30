// The one door for files. Whatever somebody gives, LADO looks what it is: a table goes the way of tables, a paper goes to its load, a letter is opened and its parts come through the same door.

import { LOADS, headingKey, matchColumns, type Table } from "@/core/match";
import type { Cell } from "@/core/clean";
import { FIELD_KEYS } from "@/core/fields";
import { openXml, readStatement, tableToRows } from "@/core/bank";
import { readEInvoice } from "@/core/einvoice";
import { MAX_BYTES } from "@/core/limits";
import { openMail } from "@/core/mail";
import { kindOf, type Found } from "@/core/paper";
import { wordsInPdf } from "@/core/pdf";
import { readTable, type ReadError } from "@/core/read";
import { PICTURES, sortOf } from "@/core/sniff";
import type { Db } from "./open";
import { invoiceOf, takeInvoice, takeStatement, type StatementCounts } from "./money";
import { addPaper, getPaper, getPrefs } from "./papers";
import { fromWords } from "./reading";
import { finishImport, getImport, getSource, readRow, startImport, type Counts } from "./work";

export type NoReason = ReadError | "heic" | "mail" | "empty" | "xml" | "offInvoices" | "noMoney";
export type Taken = { name: string } & (
  /** counts: the table was known and its loads are in. Otherwise a person looks at its columns first. */
  | { what: "table"; id: number; counts: Counts | null }
  | { what: "paper"; id: number; loadId: number | null; settled: boolean; again: boolean }
  | { what: "invoice"; id: number; again: boolean }
  | { what: "bank"; counts: StatementCounts }
  | { what: "no"; why: NoReason }
);
/** money: whoever gives this may see the bank account. who: the name for the money log. straight: a table LADO knows already goes into the main table without a question. loadId: a paper given on the page of a load. */
export type How = { straight?: boolean; loadId?: number | null; who?: string; money?: boolean };

/** A table in the same form as one that a person has explained before. */
export async function putKnown(db: Db, companyId: number, id: number): Promise<Counts | null> {
  const file = (await getImport(db, companyId, id))!, way = file.sourceId ? await getSource(db, companyId, file.sourceId) : null;
  if (!way || file.headers.some((h) => headingKey(h) && !(headingKey(h) in way.columns))) return null;
  return finishImport(db, companyId, id, file.matches.map((m) => m.field));
}

async function takeTable(db: Db, companyId: number, name: string, table: Table, straight?: boolean): Promise<Taken> {
  const id = await startImport(db, companyId, name, table);
  return { name, what: "table", id, counts: straight ? await putKnown(db, companyId, id) : null };
}

/** A PDF with the fields of one single load is a paper, and LADO can read it without anybody's help. */
function readingOf(table: Table): Found | null {
  const values = readRow(table.headers, table.rows[0], matchColumns(table).map((m) => m.field), {});
  const found = FIELD_KEYS.flatMap((f) => (values[f] === null ? [] : [[f, { value: String(values[f]), quote: "", sure: true }] as const]));
  return found.length >= 2 ? { by: "lado", values: Object.fromEntries(found) } : null;
}

export async function takeFile(db: Db, companyId: number, name: string, bytes: Uint8Array, how: How = {}, deep = 0): Promise<Taken[]> {
  const no = (why: NoReason): Taken[] => [{ name, what: "no", why }];
  if (!bytes.length) return no("empty");
  if (bytes.length > MAX_BYTES) return no("tooBig");
  const sort = sortOf(name, bytes);
  const paper = async (p: { type: string; words?: string; found?: Found | null }): Promise<Taken[]> => {
    const got = await addPaper(db, companyId, { name, bytes, loadId: how.loadId, ...p });
    // An invoice whose words are in the file can stand among the invoices at once, even without the reading service.
    const invoice = got.again || how.loadId ? null : await fromWords(db, companyId, got.id);
    return [invoice ? { name, what: "invoice", id: invoice, again: false } : { name, what: "paper", ...got }];
  };

  if (sort === "heic") return no("heic");
  if (sort === "xml") return takeXml(db, companyId, name, bytes, how);
  if (sort === "jpeg" || sort === "png" || sort === "webp") return paper({ type: PICTURES[sort] });
  if (sort === "eml" || sort === "msg") {
    const mail = await openMail(sort, bytes);
    if (!mail || deep > 2) return no("mail");
    const out: Taken[] = [];
    for (const rows of mail.tables) { const t = LOADS.findTable(rows as Cell[][]); if (t?.rows.length) out.push(await takeTable(db, companyId, mail.subject || name, t, how.straight)); }
    for (const f of mail.files) out.push(...(await takeFile(db, companyId, f.name, f.bytes, how, deep + 1)));
    // A letter with nothing in it but words is a paper itself.
    if (!out.some((t) => t.what !== "no") && mail.text.length > 20) out.push({ name, what: "paper", ...(await addPaper(db, companyId, { name: mail.subject || name, type: "text/plain", bytes: new TextEncoder().encode(`${mail.subject}\n\n${mail.text}`), words: `${mail.subject}\n${mail.text}`, loadId: how.loadId })) });
    return out.length ? out : no("empty");
  }
  const table = await readTable(name, bytes);
  if (sort === "pdf") {
    if (table === "broken" || table === "tooBig") return no(table);
    const words = await wordsInPdf(bytes), one = typeof table !== "string" && table.rows.length === 1 && (how.loadId || kindOf(name, words) !== "other");
    if (typeof table === "string" || one) return paper({ type: "application/pdf", words, found: typeof table === "string" ? null : readingOf(table) });
  }
  // A statement saved as a table looks like no list of loads. Where invoices are off it stays an ordinary table.
  const rows = typeof table === "string" ? null : tableToRows(table);
  if (rows?.length && (await getPrefs(db, companyId)).parts.includes("invoices")) return how.money ? [{ name, what: "bank", counts: await takeStatement(db, companyId, rows, how.who ?? "LADO") }] : no("noMoney");
  return typeof table === "string" ? no(table) : [await takeTable(db, companyId, name, table, how.straight)];
}

/** Files from programs: an e-invoice or a bank statement. Nobody has to read them. */
async function takeXml(db: Db, companyId: number, name: string, bytes: Uint8Array, how: How): Promise<Taken[]> {
  const words = new TextDecoder(/encoding=["']iso-8859-(1|13|15)["']/i.test(new TextDecoder("latin1").decode(bytes.slice(0, 200))) ? "iso-8859-13" : "utf-8").decode(bytes), doc = openXml(words);
  const rows = doc && readStatement(doc), invoices = doc && !rows ? readEInvoice(doc) : null;
  if (!rows && !invoices?.length) return [{ name, what: "no", why: "xml" }];
  if (!(await getPrefs(db, companyId)).parts.includes("invoices")) return [{ name, what: "no", why: "offInvoices" }];
  if (rows) return how.money ? [{ name, what: "bank", counts: await takeStatement(db, companyId, rows, how.who ?? "LADO") }] : [{ name, what: "no", why: "noMoney" }];
  const paper = await addPaper(db, companyId, { name, type: "text/plain", bytes, words: words.slice(0, 20_000), kind: "invoice" }), out: Taken[] = [];
  if (paper.again && (await getPaper(db, companyId, paper.id))?.settled) { const id = await invoiceOf(db, companyId, paper.id); return [id ? { name, what: "invoice", id, again: true } : { name, what: "paper", ...paper }]; }
  // One file may hold many invoices; the paper belongs to the first.
  for (const [n, i] of invoices!.entries()) out.push({ name: i.number ? `${name}: ${i.number}` : name, what: "invoice", id: await takeInvoice(db, companyId, i, { source: "file", paperId: n ? null : paper.id }), again: false });
  return out;
}
