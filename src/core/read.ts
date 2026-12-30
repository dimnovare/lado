// Opens a file somebody gave us. Only on the server.

import Papa from "papaparse";
import readXlsxFile from "read-excel-file/node";
import type { Cell } from "./clean";
import { MAX_BYTES } from "./limits";
import { LOADS, type Dictionary, type Table } from "./match";
import { readPdf } from "./pdf";
import { safeXlsx, TooBig } from "./unpack";

export type ReadError = "tooBig" | "oldExcel" | "notTable" | "broken" | "noHeadings" | "noRows" | "scan";
export const MAX_ROWS = 5000;

const words = (s: string) => (s.match(/\p{L}{3,}/gu) ?? []).length;

/** Older programs save CSV in a Baltic or a Cyrillic alphabet instead of UTF-8. */
function decode(bytes: Uint8Array): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    const [baltic, cyrillic] = ["windows-1257", "windows-1251"].map((e) => new TextDecoder(e).decode(bytes));
    const russian = (cyrillic.match(/[а-яё]{3,}/gi) ?? []).length;
    return russian > words(baltic) / 3 ? cyrillic : baltic;
  }
}

/** All the text of all cells together. One long text can stand in thousands of cells and takes no room in the file. */
const MAX_TEXT = 16_000_000;
const tooLong = (sheets: Cell[][][]) => { let n = 0; for (const s of sheets) for (const r of s) { n += r.length; for (const c of r) if (typeof c === "string") n += c.length; if (n > MAX_TEXT) return true; } return false; };

/** Dates are kept as plain text: a load has a day, not a moment in some time zone. No cell of a list of loads is longer than a page. */
const tidy = (rows: Cell[][]): Cell[][] => rows.map((r) => r.map((c) => (typeof c === "string" && c.length > 2000 ? c.slice(0, 2000) : c instanceof Date ? (Number.isNaN(+c) ? null : c.toISOString().slice(0, 10)) : (c ?? null))));

async function sheets(name: string, bytes: Uint8Array): Promise<Cell[][][] | ReadError> {
  const zip = bytes[0] === 0x50 && bytes[1] === 0x4b, old = bytes[0] === 0xd0 && bytes[1] === 0xcf;
  if (old) return "oldExcel";
  if (zip) {
    try {
      return (await readXlsxFile(safeXlsx(bytes))).map((s) => s.data as Cell[][]);
    } catch (e) {
      return e instanceof TooBig ? "tooBig" : "broken";
    }
  }
  if (!/\.(csv|txt|tsv)$/i.test(name)) return "notTable";
  return [Papa.parse<string[]>(decode(bytes), { skipEmptyLines: "greedy" }).data];
}

/** words: what the columns may be called. Loads and lists of companies have their own words. */
export async function readTable(name: string, bytes: Uint8Array, words: Dictionary = LOADS): Promise<Table | ReadError> {
  if (bytes.length > MAX_BYTES) return "tooBig";
  if (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) {
    const t = await readPdf(bytes, words);
    return typeof t === "string" ? t : !t.rows.length ? "noRows" : t.rows.length > MAX_ROWS ? "tooBig" : t;
  }
  const all = await sheets(name, bytes);
  if (typeof all === "string") return all;
  const clean = all.map(tidy);
  if (tooLong(clean)) return "tooBig";
  const tables = clean.map((s) => words.findTable(s)).filter((t) => t !== null);
  if (!tables.length) return "noHeadings";
  // A workbook may have several sheets: the one with the most rows is the list of loads.
  const best = tables.sort((a, b) => b.rows.length - a.rows.length)[0];
  if (!best.rows.length) return "noRows";
  return best.rows.length > MAX_ROWS ? "tooBig" : best;
}

/** Cells copied in Excel or Google Sheets arrive as text with tabs between them. */
export const readPasted = (text: string, words: Dictionary = LOADS) => readTable("pasted.tsv", new TextEncoder().encode(text), words);
