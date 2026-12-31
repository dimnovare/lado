import "server-only";
import writeExcelFile from "write-excel-file/node";
import { programRows, type Account, type Balance, type Entry } from "@/core/books";
import type { VatRow } from "@/core/vat";
import { FIELD_KEYS, isWeight } from "@/core/fields";
import { REGISTERS, type Register } from "@/core/registers";
import type { Cards } from "@/core/cards";
import type { Load } from "@/db/work";
import type { Lang, Text } from "@/text";
import { show } from "@/ui/show";
import { valuesFor } from "@/ui/values";

type Cell = string | number | Date | null;
const day = (d: string | null) => (d ? new Date(`${d}T00:00:00Z`) : null);

type Sheet = { name: string; head: string[]; rows: Cell[][]; money?: boolean };
/** Real dates and real numbers, so that Excel can sort and add them up. */
async function excel(sheets: Sheet[], name: string) {
  const cell = (v: Cell, money = false) => v === null || v === "" ? null : v instanceof Date ? { value: v, type: Date, format: "dd.mm.yyyy" } : typeof v === "number" ? { value: v, type: Number, ...(money && { format: "0.00" }) } : { value: v, type: String };
  const made = sheets.map(({ name: sheet, head, rows, money }) => ({
    sheet, stickyRowsCount: 1, data: [head.map((h) => ({ value: h, type: String, fontWeight: "bold" as const })), ...rows.map((r) => r.map((v) => cell(v, money)))],
    columns: head.map((h, i) => ({ width: Math.min(Math.max(h.length, ...rows.slice(0, 200).map((r) => (r[i] instanceof Date ? 10 : String(r[i] ?? "").length))) + 2, 44) })),
  }));
  const file = await writeExcelFile(made).toBuffer();
  return new Response(new Uint8Array(file), { headers: { "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "content-disposition": `attachment; filename="${name}"`, "cache-control": "no-store" } });
}

type Books = { month: string; chart: Account[]; theirs: Record<string, string>; entries: Entry[]; sums: Balance[]; vat: VatRow[] };
export function booksFile({ month, chart, theirs, entries, sums, vat }: Books, t: Text, lang: Lang) {
  const x = t.books, f = t.form, name = new Map(chart.map((a) => [a.code, a[lang]])), eur = (c: number) => (c ? c / 100 : null);
  return excel([
    { name: x.entries, money: true, head: ["ID", f.date, x.text, x.acc, x.name, x.debit, x.credit], rows: programRows(entries, chart, theirs, lang).map((m): Cell[] => [m.key, day(m.date), m.text, m.account, m.name, eur(m.debit), eur(m.credit)]) },
    { name: x.balance, money: true, head: [x.acc, x.name, x.start, x.debit, x.credit, x.end], rows: sums.map((s): Cell[] => [theirs[s.account] || s.account, name.get(s.account) ?? null, eur(s.before), eur(s.debit), eur(s.credit), eur(s.after)]) },
    { name: x.vat, money: true, head: [f.kind, f.party, f.code, f.country, f.net, f.rate, f.number, f.date, t.money.total], rows: vat.map((v): Cell[] => [v.code, v.party, v.partyCode, v.country, v.amount / 100, v.rate, v.number, day(v.date), v.total === null ? null : v.total / 100]) },
  ], `lado-books-${month}.xlsx`);
}

/** The same entries as plain text, for programs that do not open Excel: semicolons, dates as 2027-01-12, a point in the sums. */
export function booksText({ month, chart, theirs, entries }: Pick<Books, "month" | "chart" | "theirs" | "entries">, t: Text, lang: Lang) {
  const x = t.books, sum = (c: number) => (c ? (c / 100).toFixed(2) : "");
  const rows = [["ID", t.form.date, x.text, x.acc, x.name, x.debit, x.credit].map(plainCell), ...programRows(entries, chart, theirs, lang).map((m) => [plainCell(m.key), m.date, plainCell(m.text), plainCell(m.account), plainCell(m.name ?? ""), sum(m.debit), sum(m.credit)])];
  return new Response("\ufeff" + rows.map((r) => r.join(";")).join("\r\n") + "\r\n", { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="lado-books-${month}.csv"`, "cache-control": "no-store" } });
}
/** A cell that starts like a formula would be run by Excel, so it gets an apostrophe. */
const plainCell = (v: string) => { const s = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v; return /[",;\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };

export const allLoadsFile = (loads: Load[], t: Text, lang: Lang) =>
  excel([{ name: "LADO", head: [...FIELD_KEYS.map((f) => t.field[f]), ...REGISTERS], rows: loads.map((l) => [...FIELD_KEYS.map((f): Cell => (f === "date" ? day(l.date) : isWeight(f) ? l[f] : show(f, l[f], lang))), ...REGISTERS.map((r) => l.records[r] ?? null)]) }], "lado-loads.xlsx");

export function registerFile(r: Register, loads: Load[], cards: Cards, t: Text, lang: Lang) {
  const rows = loads.map((l) => valuesFor(r, l, cards, t, lang, true).map((v): [string, Cell] => [v.label, v.key === "date" ? day(l.date) : (v.number ?? v.value)]));
  return excel([{ name: r, head: rows[0].map(([label]) => label), rows: rows.map((x) => x.map(([, v]) => v)) }], `lado-${r.toLowerCase()}.xlsx`);
}

/** Plain text for programs: commas, dates as 2027-01-12. */
export function liveTable(loads: Load[], t: Text, lang: Lang): string {
  const rows = [[...FIELD_KEYS.map((f) => t.field[f]), ...REGISTERS], ...loads.map((l) => [...FIELD_KEYS.map((f) => (isWeight(f) || f === "date" ? String(l[f] ?? "") : show(f, l[f], lang))), ...REGISTERS.map((r) => l.records[r] ?? "")])];
  return "\ufeff" + rows.map((r) => r.map(plainCell).join(",")).join("\r\n") + "\r\n";
}
