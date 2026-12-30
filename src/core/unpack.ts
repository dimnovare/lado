// Opens an Excel file with limits. A few kilobytes can unpack to gigabytes, or say that the table ends in the last cell of the sheet; either would bring the server down.
// The library that reads the cells gets only what was unpacked and measured here, so it never sees anything else.

import { inflateRawSync } from "node:zlib";
import { zipSync } from "fflate";

const MAX_OUT = 48 * 1024 * 1024, MAX_PARTS = 2000, MAX_SHEETS = 200, MAX_CELLS = 4_000_000, LAST_ROW = 1_048_576;
export class TooBig extends Error {}

/** The parts of the file that hold text. Pictures and printer settings are left out. Follows the list at the end of the file, where the true sizes are. */
function parts(zip: Buffer): Record<string, Uint8Array> {
  let end = zip.length - 22;
  while (end >= 0 && zip.readUInt32LE(end) !== 0x06054b50) end--;
  if (end < 0) throw new Error("no list of parts");
  const count = zip.readUInt16LE(end + 10), out: Record<string, Uint8Array> = Object.create(null);
  if (count > MAX_PARTS) throw new TooBig();
  let at = zip.readUInt32LE(end + 16), left = MAX_OUT;
  for (let i = 0; i < count; i++) {
    if (zip.readUInt32LE(at) !== 0x02014b50) throw new Error("not a list of parts");
    const how = zip.readUInt16LE(at + 10), nameLength = zip.readUInt16LE(at + 28), extraLength = zip.readUInt16LE(at + 30), name = zip.toString("utf8", at + 46, at + 46 + nameLength);
    let packed = zip.readUInt32LE(at + 20), start = zip.readUInt32LE(at + 42);
    const full = zip.readUInt32LE(at + 24);
    // Some programs write sizes in the long form even for small files.
    for (let e = at + 46 + nameLength, stop = e + extraLength; e + 4 <= stop; e += 4 + zip.readUInt16LE(e + 2)) if (zip.readUInt16LE(e) === 1) {
      let long = e + 4; const next = () => Number(zip.readBigUInt64LE((long += 8) - 8));
      if (full === 0xffffffff) next();
      if (packed === 0xffffffff) packed = next();
      if (start === 0xffffffff) start = next();
    }
    at += 46 + nameLength + extraLength + zip.readUInt16LE(at + 32);
    if (!/\.xml(\.rels)?$/.test(name)) continue;
    if (zip.readUInt32LE(start) !== 0x04034b50) throw new Error("not a part");
    const from = start + 30 + zip.readUInt16LE(start + 26) + zip.readUInt16LE(start + 28), data = zip.subarray(from, from + packed);
    if (how !== 0 && how !== 8) throw new Error("an unknown way of packing");
    if (how === 0 && data.length > left) throw new TooBig();
    try { out[name] = how ? inflateRawSync(data, { maxOutputLength: Math.max(left, 1) }) : data; } catch (e) { throw (e as NodeJS.ErrnoException).code === "ERR_BUFFER_TOO_LARGE" ? new TooBig() : e; }
    left -= out[name].length;
  }
  return out;
}

const column = (letters: string) => [...letters].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0);
// The reader forgets every prefix, so x:row and x:r count like row and r. Only xmlns:r is a declaration.
const MARKS = /<(?:[^\s<>/]+:)?(row|c|v|is|sheet)(?=[\s/>])|(?<=[\s"'])(?!xmlns:)(?:[^\s="'<>/]+:)?r\s*=\s*(?:"([^"]*)"|'([^']*)')/g;

/** How many cells the reader would have to make for this sheet. Never less than the truth: what is not certain counts as more. */
function measure(xml: string): { cells: number; sheets: number } {
  let row = 0, wide = 0, made = 0, lastRow = 0, lastColumn = 0, sheets = 0;
  for (const [, tag, a, b] of xml.matchAll(MARKS)) {
    if (tag === "row") { made += wide; wide = 0; row++; }
    else if (tag === "c") wide++;
    else if (tag === "sheet") sheets++;
    else if (tag) { lastRow = Math.max(lastRow, row, 1); lastColumn = Math.max(lastColumn, wide); }
    else {
      const m = /^([A-Z]{0,3})([1-9]\d{0,6})$/.exec(a ?? b);
      if (!m || Number(m[2]) > LAST_ROW) throw new Error("not a cell of a sheet");
      row = Math.max(row, Number(m[2])); wide = Math.max(wide, column(m[1]));
    }
  }
  return { cells: made + wide + lastRow * lastColumn, sheets };
}

/** The same Excel file, unpacked, measured and put together again without packing. */
export function safeXlsx(bytes: Uint8Array): Buffer {
  const all = parts(Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength));
  let sum = 0, most = 0, sheets = 0;
  for (const part of Object.values(all)) {
    const text = Buffer.from(part.buffer, part.byteOffset, part.byteLength).toString("latin1");
    // Only a part with sheetData can hold cells; the list of sheets may stand in any part.
    const table = text.includes("sheetData"), found = measure(table ? text : text.replace(/\br\s*=/g, "")); sheets += found.sheets;
    if (table) { sum += found.cells; most = Math.max(most, found.cells); }
  }
  // One sheet may be named many times in the list of sheets, and is then read as many times.
  if (sheets > MAX_SHEETS || sum > MAX_CELLS || most * Math.max(sheets, 1) > MAX_CELLS * 5) throw new TooBig();
  return Buffer.from(zipSync(all, { level: 0 }));
}
