// Opens an Excel file with limits. A few kilobytes can unpack to gigabytes, or say that the table ends in the last cell of the sheet; either would bring the server down.
// The library that reads the cells gets only what was unpacked and measured here, so it never sees anything else.

import { inflateRawSync } from "node:zlib";
import { zipSync } from "fflate";
import { Parser } from "saxen";

const MAX_OUT = 48 * 1024 * 1024, MAX_PARTS = 2000, MAX_SHEETS = 200, MAX_CELLS = 4_000_000, MAX_FORMAT = 255, MAX_FORMATS = 5000, LAST_ROW = 1_048_576;
export class TooBig extends Error {}

/** The parts of the file that hold text. Pictures, printer settings and data of other programs are left out. Follows the list at the end of the file, where the true sizes are. */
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
    if (!/\.xml(\.rels)?$/.test(name) || /^\/?(customXml|docProps)\//.test(name)) continue;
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
/** A name the way the library sees it. It forgets the prefix, and after xmlns only the first colon does not count. Kept step for step the same as createXmlParser of read-excel-file. */
function bare(name: string, attribute = false): string {
  for (let i = 0; i < name.length; i++) if (name[i] === ":" && !(attribute && i === 5 && name.startsWith("xmlns"))) return name.slice(i + 1);
  return name;
}

/** What the library would have to make for this part: every cell, every row up to the last one, also the empty ones, and every corner of a merged field. It is read with the same tokenizer the library has inside, so both see the same marks. Never less than the truth: what is not certain counts as more.
 *  Sheets that contradict themselves are refused, because the library then counts on from a place nobody would expect: a cell that names another row than its own, a cell outside a row, a row inside a row, cells twice. No program writes such a file.
 *  Everything else the library reacts to grows only with the file itself; test/safe.test.ts keeps the list. */
export function measure(xml: string): { cells: number; sheets: number } {
  let row = 0, wide = 0, lastRow = 0, lastColumn = 0, made = 0, corners = 0, formats = 0, sheets = 0, table = false;
  // Where the cells of the open row stand. next: it has no number, so it follows the row before it. first: its first cell may still tell.
  let at: number | "first" | "next" | null = null;
  const odd = () => { throw new Error("not a sheet"); };
  const parser = new Parser();
  parser.on("error", (e) => { throw e; });
  parser.on("closeTag", (name) => { if (bare(name) === "row") at = null; });
  parser.on("openTag", (name, attributes, decode) => {
    const tag = bare(name);
    // The values of this mark, by the names the library knows them under.
    const own = () => { const all = attributes() || {}; for (const key in all) all[bare(key, true)] = decode(all[key]); return all; };
    if (tag === "sheet") sheets++;
    else if (tag === "mergeCell" || tag === "dimension") corners += (own().ref ?? "").split(":", MAX_CELLS + 1).length;
    // Excel itself allows 255 letters and a few hundred formats. The library looks through a format in time that grows with the square of its length.
    else if (tag === "numFmt") { if (++formats > MAX_FORMATS || (own().formatCode ?? "").length > MAX_FORMAT) throw new TooBig(); }
    else if (tag === "sheetData") { if (table) odd(); table = true; }
    else if (!table) return;
    else if (tag === "v" || tag === "is") { lastRow = Math.max(lastRow, row, 1); lastColumn = Math.max(lastColumn, wide); }
    else if (tag === "row" || tag === "c") {
      if ((tag === "row") !== (at === null)) odd();
      if (tag === "row") { made += wide; wide = 0; row++; at = "first"; } else wide++;
      const { r } = own();
      if (!r) { if (tag === "c" && at === "first") at = "next"; return; }
      const m = (tag === "row" ? /^()([1-9]\d{0,6})$/ : /^([A-Z]{1,3})([1-9]\d{0,6})$/).exec(r), n = Number(m?.[2]);
      if (!m || n > LAST_ROW || (tag === "c" && at !== "first" && at !== n)) return odd();
      at = n; row = Math.max(row, n); wide = Math.max(wide, column(m[1]));
    }
  });
  parser.write(xml).end();
  return { cells: made + wide + row + corners + lastRow * lastColumn, sheets };
}

/** The same Excel file, unpacked, measured and put together again without packing. */
export function safeXlsx(bytes: Uint8Array): Buffer {
  const all = parts(Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength));
  let sum = 0, most = 0, longest = 0, sheets = 0;
  for (const part of Object.values(all)) {
    const found = measure(new TextDecoder().decode(part));
    sheets += found.sheets; sum += found.cells; most = Math.max(most, found.cells); longest = Math.max(longest, part.length);
  }
  // One sheet may be named many times in the list of sheets, and is then read as many times.
  if (sheets > MAX_SHEETS || sum > MAX_CELLS || most * Math.max(sheets, 1) > MAX_CELLS * 5 || longest * sheets > MAX_OUT * 5) throw new TooBig();
  return Buffer.from(zipSync(all, { level: 0 }));
}
