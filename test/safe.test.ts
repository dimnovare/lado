import fs from "node:fs";
import { deflateRawSync } from "node:zlib";
import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { readTable } from "@/core/read";
import { measure } from "@/core/unpack";
import { direct, strict } from "../scripts/direct.mjs";

describe("the address of the hosted database", () => {
  it("one setting is enough for Neon, and another host is left as it is", () => {
    const at = (h: string) => `postgresql://u:p-pooler@${h}/lado?sslmode=require`;
    expect(direct({ DATABASE_URL: at("ep-calm-1-pooler.eu-central-1.aws.neon.tech") })).toBe(strict(at("ep-calm-1.eu-central-1.aws.neon.tech")));
    expect(direct({ DATABASE_URL: at("db-pooler.example.com") })).toBe(strict(at("db-pooler.example.com")));
    expect(direct({ DATABASE_URL: "a", DATABASE_URL_UNPOOLED: "b" })).toBe("b"); expect(direct({})).toBeUndefined();
    // The certificate of the server is always checked in full, whatever a later version of the library makes of "require".
    const mode = (m: string) => `postgres://a:sslmode=require@h/d?${m}`; for (const m of ["require", "prefer", "verify-ca"]) expect(strict(mode(`sslmode=${m}&channel_binding=require`))).toBe(mode("sslmode=verify-full&channel_binding=require"));
    for (const m of ["sslmode=disable", "sslmode=verify-full", ""]) expect(strict(mode(m))).toBe(mode(m)); expect(direct({ DATABASE_URL: mode("sslmode=require") })).toBe(mode("sslmode=verify-full"));
  });
});

const NS = "http://schemas.openxmlformats.org", x = (s: string) => strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>${s}`);
const cell = (at: string, v: string) => `<c r="${at}" t="inlineStr"><is><t>${v}</t></is></c>`;
const HEAD = `<row r="1">${["Loading date", "Order", "Weight kg", "Truck"].map((h, i) => cell(`${"ABCD"[i]}1`, h)).join("")}</row><row r="2">${cell("A2", "03.12.2026")}${cell("B2", "77-1")}<c r="C2"><v>22480</v></c>${cell("D2", "871 QZX")}</row>`;
const parts = (rows: string, sheets = 1) => ({
  "[Content_Types].xml": x(`<Types xmlns="${NS}/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/></Types>`),
  "_rels/.rels": x(`<Relationships xmlns="${NS}/package/2006/relationships"><Relationship Id="rId1" Type="${NS}/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`),
  "xl/workbook.xml": x(`<workbook xmlns="${NS}/spreadsheetml/2006/main" xmlns:r="${NS}/officeDocument/2006/relationships"><sheets>${Array.from({ length: sheets }, (_, i) => `<sheet name="S${i}" sheetId="${i + 1}" r:id="rId1"/>`).join("")}</sheets></workbook>`),
  "xl/_rels/workbook.xml.rels": x(`<Relationships xmlns="${NS}/package/2006/relationships"><Relationship Id="rId1" Type="${NS}/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`),
  "xl/worksheets/sheet1.xml": x(`<worksheet xmlns="${NS}/spreadsheetml/2006/main"><sheetData>${rows}</sheetData></worksheet>`),
});
const book = (rows: string, sheets?: number) => zipSync(parts(rows, sheets), { level: 6 });
const read = (b: Uint8Array) => readTable("a.xlsx", b);
/** Refused, or read as the little that it is. */
const harmless = (t: Awaited<ReturnType<typeof readTable>>) => t === "tooBig" || t === "broken" || (typeof t !== "string" && t.rows.length <= 2);
const rows = async (b: Uint8Array) => { const t = await read(b); return typeof t === "string" ? t : t.rows.length; };

describe("the measure of a sheet", () => {
  /** The library's own reader of one sheet, taken from inside, so that a new version of it that counts differently shows up here. */
  const inside = async (file: string) => (await import(/* @vite-ignore */ new URL(`../node_modules/read-excel-file/modules/${file}`, import.meta.url).href)).default;
  it("knows every mark the library reacts to", () => {
    // If this fails after an update: read what the library does with the new mark, and whether it can cost more than its place in the file.
    const marks = (f: string) => [...new Set([...fs.readFileSync(`node_modules/read-excel-file/modules/xlsx/xml/${f}.js`, "utf8").replace(/^\s*(\/\/|\*).*$/gm, "").matchAll(/tagName [=!]==? ['"](\w+)['"]/g)].map((m) => m[1]))].sort().join(" ");
    expect(fs.readdirSync("node_modules/read-excel-file/modules/xlsx/xml").filter((f) => f.endsWith(".js")).join(" ")).toBe("parseBoolean.js parseCellAddress.js parseFilePaths.js parseSharedStrings.js parseSheet.js parseSheetDataCell.js parseStyles.js parseSummary.js unescapeString.js");
    expect(["parseSheet", "parseSummary", "parseFilePaths", "parseSharedStrings", "parseStyles"].map(marks)).toEqual(["c dimension f is mergeCell r rPh row sheetData t v", "sheet workbookPr", "Relationship", "r rPh si t", "cellStyleXfs cellXfs numFmt xf"]);
  });
  it("is never less than what the library builds", async () => {
    const parseSheet = await inside("xlsx/xml/parseSheet.js"), parseXml = await inside("xml/parseXml.js");
    let seed = 20261230; const rnd = (n: number) => (seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff) % n, pick = <T,>(a: T[]) => a[rnd(a.length)];
    const prefix = () => (rnd(12) ? "" : pick(["x:", ":", "xmlns:a:", "à:"])), address = (row: number) => `${pick(["A", "B", "C", "Z", "AB"])}${rnd(9) ? row : row + rnd(4)}`;
    const attribute = (value: string) => (rnd(3) ? ` ${prefix()}r="${value}"` : ""), c = (row: number): string => { const n = `${prefix()}c`; return `<${n}${attribute(address(row))}${rnd(2) ? "/>" : `>${rnd(12) ? "<v>1</v>" : c(row)}</${n}>`}`; };
    let read = 0, refused = 0;
    for (let i = 0; i < 20_000; i++) {
      let row = 0, xml = "<worksheet><sheetData>";
      for (let k = 1 + rnd(4); k > 0; k--) { row += 1 + rnd(3); const cells = Array.from({ length: rnd(4) }, () => c(row)).join(""), n = `${prefix()}row`; xml += (rnd(25) ? "" : c(row)) + `<${n}${attribute(String(row))}>${cells}</${n}>` + (rnd(60) ? "" : "</sheetData><sheetData>"); }
      xml += "</sheetData></worksheet>";
      let built = 0; try { const { rows } = await parseSheet(xml, parseXml, { sharedStrings: [], styles: [], options: {} }); built = rows.length + rows.reduce((n: number, r: unknown[]) => n + r.length, 0); } catch { continue; }
      let mine; try { mine = measure(xml).cells; } catch { refused++; continue; }
      read++; if (mine < built) expect.fail(`${mine} counted, ${built} built: ${xml}`);
    }
    expect(read).toBeGreaterThan(3000); expect(refused).toBeGreaterThan(50);
  });
});

describe("Excel files that try to be too much", () => {
  it("reads an honest file", async () => { expect(await rows(book(HEAD))).toBe(1); expect(await rows(book(HEAD, 12))).toBe(1); });
  it("reads a file with an empty painted cell in the last row", async () => expect(await rows(book(`${HEAD}<row r="1048576"><c r="D1048576" s="1"/></row>`))).toBe(1));
  it("refuses a cell at the far end of the sheet", async () => {
    expect(await read(book(`${HEAD}<row r="1048576">${cell("XFD1048576", "x")}</row>`))).toBe("tooBig");
    expect(await read(book(HEAD + Array.from({ length: 4000 }, (_, i) => `<row r="${i + 3}">${cell(`XFD${i + 3}`, "x")}</row>`).join("")))).toBe("tooBig");
  });
  it("refuses it also without numbers, with other quotes and out of the usual order", async () => {
    expect(await read(book(`<row>${`<c><v>1</v></c>`.repeat(9000)}</row>${"<row><c><v>1</v></c></row>".repeat(9000)}`))).toBe("tooBig");
    expect(await read(book(`${HEAD}<row r='900000'><c t="n" r='XFD900000'><v>1</v></c></row>`))).toBe("tooBig");
    expect(harmless(await read(book(`${HEAD}<row r='900000'><c t="n"r = 'XFD900000'><v>1</v></c></row>`)))).toBe(true);
  });
  it("refuses it behind a prefix, which the reader forgets", async () => {
    for (const row of [`<row x:r="1048576"><c x:r="XFD1048576"><v>1</v></c></row>`, `<x:row x:r="1048576"><x:c x:r="XFD1048576"><x:v>1</x:v></x:c></x:row>`]) expect(await read(book(HEAD + row))).toBe("tooBig");
    expect(await read(book(`${HEAD}<row x:r="1000000000"><c><v>1</v></c></row>`))).toBe("broken");
    // Odd prefixes the tokenizer lets through: an empty one, one after xmlns, one with a letter that is not Latin.
    for (const r of [":r", "xmlns:a:r", "à:r", "x:y:r"]) expect(harmless(await read(book(`${HEAD}<row r="900000"><c ${r}="XFD900000"><v>1</v></c></row>`))), r).toBe(true);
    for (const [a, z] of [["<:row", "</:row>"], ["<à:row", "</à:row>"]]) expect(harmless(await read(book(`${HEAD}${a} r="1048576"><c r="XFD1048576"><v>1</v></c>${z}`))), a).toBe(true);
  });
  it("refuses a sheet whose cells contradict their row", async () => {
    const next = (i: number) => `<row r="${i}"><c r="A${i}"/><c r="XFD${i + 1}"/></row>`, wide = `${HEAD}${Array.from({ length: 2000 }, (_, i) => (i % 2 ? `<row r="${i + 3}"><c><v>1</v></c></row>` : next(i + 3))).join("")}`;
    expect(await read(book(wide))).toBe("broken");
    for (const odd of [`<c r="XFD3"/><row r="3"><c><v>1</v></c></row>`, `<row r="3"><c r="XFD3"/><row><c><v>1</v></c></row></row>`, `<row><c/><c r="XFD9"/></row>`, `<row><c r="A5"/><c r="B6"/></row>`, `</sheetData><sheetData><row r="3"><c r="A3"><v>1</v></c></row>`]) expect(await read(book(HEAD + odd)), odd).toBe("broken");
    // Without a number of its own a row may take it from its first cell, and cells may leave theirs out.
    for (const fine of [`<row><c r="A5"/><c r="B5"><v>1</v></c><c><v>2</v></c></row>`, `<row><c><v>1</v></c><c/><c><v>2</v></c></row>`, `<row r="7"/>`]) expect(typeof (await read(book(HEAD + fine))), fine).toBe("object");
  });
  it("refuses many sheets that are nothing but empty rows, and one long sheet linked many times", async () => {
    const many = (body: string, files: number, names: number) => { const p = parts("", names), old = (f: keyof typeof p) => new TextDecoder().decode(p[f]).replace(/^<\?.*?\?>/, ""); let n = 0;
      return zipSync({ ...p, "xl/workbook.xml": x(old("xl/workbook.xml").replace(/r:id="rId1"/g, () => `r:id="rId${++n}"`)),
        "xl/_rels/workbook.xml.rels": x(`<Relationships xmlns="${NS}/package/2006/relationships">${Array.from({ length: names }, (_, i) => `<Relationship Id="rId${i + 1}" Type="${NS}/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${(i % files) + 1}.xml"/>`).join("")}</Relationships>`),
        ...Object.fromEntries(Array.from({ length: files }, (_, i) => [`xl/worksheets/sheet${i + 1}.xml`, x(`<worksheet>${body}</worksheet>`)])) }, { level: 6 }); };
    expect(await rows(many(`<sheetData>${HEAD}</sheetData>`, 12, 12))).toBe(1);
    expect(await read(many(`<sheetData><row r="1048576"/></sheetData>`, 190, 190))).toBe("tooBig"); expect(await read(many(`<sheetData><row r="1048576"/></sheetData>`, 1, 190))).toBe("tooBig");
    expect(await read(many(`<sheetData>${HEAD}</sheetData>${"<a/>".repeat(1_000_000)}`, 1, 190))).toBe("tooBig");
    expect(await read(many(`<sheetData>${HEAD}</sheetData><mergeCells>${`<mergeCell ref="A1"/>`.repeat(150_000)}</mergeCells>`, 1, 190))).toBe("tooBig");
  });
  it("refuses a merged field with millions of corners and a number format of millions of pieces", async () => {
    const p = parts(HEAD), sheet = (more: string) => zipSync({ ...p, "xl/worksheets/sheet1.xml": x(`<worksheet>${more}<sheetData>${HEAD}</sheetData></worksheet>`) }), far = `A1${":A1".repeat(5_000_000)}`;
    for (const body of [`<dimension ref="A1:D2"/>`, `<mergeCells><mergeCell ref="A1:B1"/></mergeCells>`]) expect(await rows(sheet(body)), body).toBe(1);
    for (const body of [`<dimension x:ref="${far}"/>`, `<mergeCells><mergeCell ref="${far}"/></mergeCells>`]) expect(await read(sheet(body))).toBe("tooBig");
    const format = (code: string) => zipSync({ ...p, "xl/styles.xml": x(`<styleSheet><numFmts><numFmt numFmtId="200" formatCode="${code}"/></numFmts></styleSheet>`) });
    expect(await rows(format("yyyy-mm-dd;@"))).toBe(1); expect(await read(format(";".repeat(3000)))).toBe("tooBig");
    const many = (n: number) => zipSync({ ...p, "xl/styles.xml": x(`<styleSheet><numFmts>${Array.from({ length: n }, (_, i) => `<numFmt numFmtId="${200 + i}" formatCode="${"[".repeat(240)}${i}"/>`).join("")}</numFmts></styleSheet>`) }); expect(await rows(many(400))).toBe(1); expect(await read(many(6000))).toBe("tooBig");
  });
  it("refuses one long text in very many cells", async () => {
    const long = "x".repeat(1900), rows = Array.from({ length: 4000 }, (_, i) => `<row r="${i + 3}">${["A", "B", "C", "D"].map((c) => `<c r="${c}${i + 3}" t="s"><v>0</v></c>`).join("")}</row>`).join("");
    const p = parts(HEAD + rows), shared = { ...p, "xl/sharedStrings.xml": x(`<sst xmlns="${NS}/spreadsheetml/2006/main" count="1" uniqueCount="1"><si><t>${long}</t></si></sst>`), "xl/_rels/workbook.xml.rels": x(new TextDecoder().decode(p["xl/_rels/workbook.xml.rels"]).replace(/^<\?.*?\?>/, "").replace("</Relationships>", `<Relationship Id="rId2" Type="${NS}/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/></Relationships>`)) };
    const file = zipSync(shared, { level: 6 }); expect(file.length).toBeLessThan(200_000); expect(await read(file)).toBe("tooBig");
  });
  it("counts the list of sheets wherever it stands", async () => {
    const p = parts(HEAD, 300), hidden = { ...p, "xl/workbook.xml": x(new TextDecoder().decode(p["xl/workbook.xml"]).replace(/^<\?.*?\?>/, "").replace("<sheets>", "<!-- sheetData --><sheets>")) }; expect(await read(zipSync(hidden))).toBe("tooBig"); expect(await read(book(HEAD, 300))).toBe("tooBig");
  });
  it("refuses an address that is not a cell", async () => { for (const r of ["A1e9", "A99999999", "AAAA1", "A0"]) expect(await read(book(`${HEAD}<row><c r="${r}"><v>1</v></c></row>`))).toBe("broken"); });
  it("reads an address written with a code the way the library does", async () => { const at = (r: string) => read(book(`${HEAD}<row><c r="${r}"><v>1</v></c></row>`)); expect(harmless(await at("&#88;FD9"))).toBe(true); expect(await at("&#88;FD1048576")).toBe("tooBig"); });
  it("reads a very long table without falling over", async () => { const long = await readTable("a.csv", strToU8(`Loading date;Order;Weight kg;Truck\n${"03.12.2026;7;22480;871 QZX\n".repeat(200_000)}`) as Uint8Array); expect(long).toBe("tooBig"); expect(await rows(book(`${HEAD}<row r="900000"><c r="A900000" s="1"/></row>`))).toBe(1); });
  it("refuses one big sheet named many times", async () => { const wide = HEAD + Array.from({ length: 3000 }, (_, i) => `<row r="${i + 3}">${cell(`CV${i + 3}`, "x")}</row>`).join(""); expect(await rows(book(wide))).toBeTypeOf("number"); expect(await read(book(wide, 300))).toBe("tooBig"); });
  it("stops unpacking at the limit, whatever the file says about its size", async () => {
    const small = book(HEAD), name = "xl/media/a.xml", nothing = deflateRawSync(Buffer.alloc(120 * 1024 * 1024), { level: 9 });
    const at = Buffer.from(small).lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6])), end = Buffer.from(small.subarray(at)), list = end.readUInt32LE(16);
    const local = Buffer.alloc(30); local.writeUInt32LE(0x04034b50); local.writeUInt16LE(8, 8); local.writeUInt32LE(nothing.length, 18); local.writeUInt32LE(100, 22); local.writeUInt16LE(name.length, 26);
    const line = Buffer.alloc(46); line.writeUInt32LE(0x02014b50); line.writeUInt16LE(8, 10); line.writeUInt32LE(nothing.length, 20); line.writeUInt32LE(100, 24); line.writeUInt16LE(name.length, 28); line.writeUInt32LE(list, 42);
    const added = Buffer.concat([local, Buffer.from(name), nothing]); end.writeUInt16LE(end.readUInt16LE(10) + 1, 10); end.writeUInt32LE(list + added.length, 16);
    const bomb = Buffer.concat([small.subarray(0, list), added, small.subarray(list, at), line, Buffer.from(name), end]);
    expect(bomb.length).toBeLessThan(200_000); expect(await read(bomb)).toBe("tooBig");
  });
  it("says that a cut or foreign file is broken", async () => {
    const b = fs.readFileSync("samples/practice-table.xlsx");
    for (const cut of [b.subarray(0, 900), b.subarray(0, b.length - 30), zipSync({ "a.txt": strToU8("hi") })]) expect(await read(new Uint8Array(cut))).toBe("broken");
  });
});
