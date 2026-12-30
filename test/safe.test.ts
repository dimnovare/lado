import fs from "node:fs";
import { deflateRawSync } from "node:zlib";
import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { readTable } from "@/core/read";
import { direct } from "../scripts/direct.mjs";

describe("the address of the hosted database", () => {
  it("one setting is enough for Neon, and another host is left as it is", () => {
    const at = (h: string) => `postgresql://u:p-pooler@${h}/lado?sslmode=require`;
    expect(direct({ DATABASE_URL: at("ep-calm-1-pooler.eu-central-1.aws.neon.tech") })).toBe(at("ep-calm-1.eu-central-1.aws.neon.tech"));
    expect(direct({ DATABASE_URL: at("db-pooler.example.com") })).toBe(at("db-pooler.example.com"));
    expect(direct({ DATABASE_URL: "a", DATABASE_URL_UNPOOLED: "b" })).toBe("b"); expect(direct({})).toBeUndefined();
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
