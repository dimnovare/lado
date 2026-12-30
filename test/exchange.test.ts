// The ways in and out: PDF, pasted cells, Google Sheets, company cards, registers, keys, the door for programs.
import fs from "node:fs";
import { sql } from "drizzle-orm";
import readXlsxFile from "read-excel-file/node";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { giveLoad, openapi, takeLoads } from "@/core/api";
import { clean } from "@/core/clean";
import { cardsMissing, cleanCard, COMPANY_LIST, type Card, type Cards } from "@/core/cards";
import { openIn, stepFor, stepOf } from "@/core/check";
import { emptyLoad, FIELD_KEYS, type LoadValues } from "@/core/fields";
import type { Table } from "@/core/match";
import { pakisFile, pakisReport } from "@/core/pakis";
import { linesOf, tableInLines } from "@/core/pdf";
import { LOADS } from "@/core/match";
import { readPasted, readTable } from "@/core/read";
import { fromEstonia, fromLatvia, lookUpFirm, searchName } from "@/core/registry";
import { csvAddress, fetchSheet } from "@/core/sheet-link";
import { listKeys, makeKey, removeKey, useKey as openWith } from "@/db/keys";
import { open, type Db } from "@/db/open";
import { cleanSame, countOpen, finishCompanies, finishImport, getImport, listCardQuestions, listCards, listLoads, listOutlets, listParties, listSources, removeSource, saveCard, saveOutlet, saveRecord, saveSource, startImport, takeFromProgram } from "@/db/work";
import { LANGS } from "@/text";
import { valuesFor } from "@/ui/values";

vi.mock("server-only", () => ({}));
let db: Db;
beforeAll(async () => { db = await open("memory"); }, 30_000);
beforeEach(async () => { await db.execute(sql`truncate loads, imports, records, changes, memory, sources, parties, outlets, keys, papers, paper_files, prefs, rules restart identity cascade`); });

const load = (v: Partial<LoadValues>): LoadValues => ({ ...emptyLoad(), ...v });
const full = load({ date: "2027-01-12", ref: "1", sender: "Paper A", fromPlace: "Tartu", fromCountry: "EE", receiver: "Mill B", toPlace: "Rīga", toCountry: "LV", material: "Cardboard", wasteCode: "150101", kg: 24350, carrier: "Trans C", truck: "412 BKT" });
const table: Table = { headers: ["Date", "Order no", "From", "To", "Kogus"], rows: [["12.01.2027", "A1", "Tartu", "Rīga", "24,35"], ["13.01.2027", "A2", "Tartu", "Narva", "23,1"]] };
const card = { code: "00000101", address: "Näidise 1", contact: "Mari", phone: "+372 000 0101", email: "a@example.com" };
const give = async (t = table, origin = {}, said = {}) => { const id = await startImport(db, 1, "plan.csv", t, origin); const f = (await getImport(db, 1, id))!; return finishImport(db, 1, id, f.matches.map((m) => (m.field as never)), said); };

describe("PDF", () => {
  const item = (str: string, x: number, y: number, w = str.length * 5) => ({ str, x, y, w, h: 10 });
  it("reads the practice PDF, wrapped cells included, without the total", async () => {
    const t = await readTable("p.pdf", new Uint8Array(fs.readFileSync("samples/practice-list.pdf"))) as Table;
    expect(t.headers).toEqual(["Loading date", "Order no", "Sender", "Place of loading", "Receiver", "Place of unloading", "Goods", "Waste code", "Net weight, kg"]);
    expect(t.rows).toHaveLength(5);
    expect(t.rows[0]).toEqual(["01.02.2027", "7001", "Näidis Paber OÜ", "Tallinn", "Paraugs Serviss SIA", "Rīga", "Cardboard, pressed in bales", "15 01 01", "22 640"]);
    expect(t.rows.map((r) => r[8])).toEqual(["22 640", "21 380", "18 920", "23 470", "19 150"]);
  });
  it("joins a name written on two lines with its own row", () => {
    const t = tableInLines(linesOf([item("Date", 0, 100), item("Sender", 80, 100), item("Weight", 200, 100), item("12.01.2027", 0, 80), item("Näidis Paber", 80, 80), item("24350", 200, 80), item("ja Papp OÜ", 80, 68), item("13.01.2027", 0, 50), item("Teine OÜ", 80, 50), item("21000", 200, 50), item("Total", 0, 30), item("45350", 200, 30)]), LOADS);
    expect(t).toEqual({ headers: ["Date", "Sender", "Weight"], rows: [["12.01.2027", "Näidis Paber ja Papp OÜ", "24350"], ["13.01.2027", "Teine OÜ", "21000"]] });
  });
  it("reads a ticket on each page, beside the label or under it", () => {
    const page = (n: number, date: string, kg: string) => linesOf([item("Weighing ticket", 0, 200), item("Date:", 0, 180), item(date, 90, 180), item("Truck:", 0, 165), item("412 BKT", 90, 165), item("Weight: " + kg, 0, 150)], n);
    expect(tableInLines([...page(1, "12.01.2027", "24 350 kg"), ...page(2, "13.01.2027", "21 000 kg")], LOADS)).toEqual({ headers: ["Date", "Truck", "Weight"], rows: [["12.01.2027", "412 BKT", "24 350 kg"], ["13.01.2027", "412 BKT", "21 000 kg"]] });
  });
  it("says that a picture has no text", async () => {
    const pdf = "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 99 99]>>endobj\ntrailer<</Root 1 0 R>>";
    expect(await readTable("scan.pdf", new TextEncoder().encode(pdf))).toBe("scan");
  });
});

it("reads cells pasted from Excel, line breaks inside a cell too", async () => {
  expect(await readPasted('Date\tFrom\tWeight\r\n12.01.2027\t"Tartu\nRingtee 1"\t24,35\r\n')).toEqual({ headers: ["Date", "From", "Weight"], rows: [["12.01.2027", "Tartu\nRingtee 1", "24,35"]] });
  expect(await readPasted("hello")).toBe("noHeadings");
});

describe("Google Sheets", () => {
  const id = "1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789", link = `https://docs.google.com/spreadsheets/d/${id}/edit?usp=sharing#gid=42`;
  it("turns a link into the address of the CSV, and refuses any other address", () => {
    expect(csvAddress(link)).toBe(`https://docs.google.com/spreadsheets/d/${id}/export?format=csv&gid=42`);
    expect(csvAddress(`https://docs.google.com/spreadsheets/d/e/2PACX-${id}/pubhtml`)).toBe(`https://docs.google.com/spreadsheets/d/e/2PACX-${id}/pub?output=csv`);
    for (const bad of ["", "hello", `http://docs.google.com/spreadsheets/d/${id}/edit`, `https://docs.google.com.evil.test/spreadsheets/d/${id}`, `https://docs.google.com@evil.test/spreadsheets/d/${id}`, `https://docs.google.com:8080/spreadsheets/d/${id}/`, "https://docs.google.com/document/d/abcdefghijklmnopqrstuvwxyz/edit", "http://localhost:3500/", "file:///c:/x"]) expect(csvAddress(bad)).toBeNull();
  });
  const says = (...all: Response[]) => vi.fn(async () => all.shift()!) as unknown as typeof fetch;
  const to = (location: string) => new Response(null, { status: 307, headers: { location } });
  it("follows Google's own redirect and takes the name of the sheet", async () => {
    const get = says(to("https://doc-0-0-sheets.googleusercontent.com/export/x"), new Response("Date,Weight\n12.01.2027,24350", { headers: { "content-type": "text/csv", "content-disposition": "attachment; filename=\"x.csv\"; filename*=UTF-8''Loading%20plan.csv" } }));
    const r = await fetchSheet(link, get); expect(r).toMatchObject({ name: "Loading plan" }); expect(new TextDecoder().decode((r as { bytes: Uint8Array }).bytes)).toContain("24350");
  });
  it("never goes to a sign-in page or anywhere else", async () => {
    const get = says(to("https://accounts.google.com/ServiceLogin")); expect(await fetchSheet(link, get)).toBe("closed"); expect(get).toHaveBeenCalledTimes(1);
    expect(await fetchSheet(link, says(to("http://169.254.169.254/")))).toBe("closed"); expect(await fetchSheet("https://example.com/x.csv", says())).toBe("notSheet");
    expect(await fetchSheet(link, says(new Response("<html>", { headers: { "content-type": "text/html" } })))).toBe("closed"); expect(await fetchSheet(link, says(new Response("", { status: 500 })))).toBe("noAnswer");
    expect(await fetchSheet(link, vi.fn(async () => { throw new Error("offline"); }) as unknown as typeof fetch)).toBe("noAnswer");
    expect(await fetchSheet(link, says(new Response("x".repeat(5 * 1024 * 1024), { headers: { "content-type": "text/csv" } })))).toBe("tooBig");
  });
});

describe("a way in", () => {
  it("fills what the file does not say and is recognised the next time", async () => {
    const { same } = cleanSame({ sender: "Paper A", wasteCode: "15 01 01", truck: "" }); expect(same).toEqual({ sender: "Paper A", wasteCode: "150101" });
    await give(table, {}, { same, unit: "t" });
    expect((await listLoads(db, 1)).map((l) => [l.sender, l.wasteCode, l.kg])).toEqual([["Paper A", "150101", 23100], ["Paper A", "150101", 24350]]);
    const [way] = await listSources(db, 1); expect(way).toMatchObject({ kind: "file", name: "plan", same, unit: "t", added: 2, total: 2 });
    await give({ ...table, rows: [...table.rows, ["14.01.2027", "A3", "Tartu", "Rīga", "9,5"]] });
    const all = await listLoads(db, 1); expect(all).toHaveLength(3); expect(all[0]).toMatchObject({ sender: "Paper A", kg: 9500, sourceId: way.id });
    expect(await listSources(db, 1)).toMatchObject([{ id: way.id, added: 1, known: 2, total: 3 }]);
  });
  it("does not understand a wrong constant", () => expect(cleanSame({ wasteCode: "paper", fromCountry: "Narnia", sender: "X" })).toEqual({ same: { sender: "X" }, bad: ["fromCountry", "wasteCode"] }));
  it("does not make a load out of constants alone", async () => { expect(await give({ headers: ["Date", "Weight", "Remark"], rows: [["12.01.2027", "24 350", ""], [null, null, "thanks"], [null, "47 450", ""]] }, {}, { same: { sender: "Paper A" } })).toMatchObject({ added: 1 }); });
  it("leaves out a total, wherever the word stands, but not a company of that name", async () => {
    const t: Table = { headers: ["Date", "Sender", "Waste code", "Netto"], rows: [["12.01.2027", "Total Papier", "15 01 01", "24 000"], [null, null, "Total", "864 020"], [null, "Kokku:", null, "864 020"], [null, "Total Papier", "15 01 02", "9 000"]] };
    expect(await give(t)).toMatchObject({ added: 2 });
  });
  it("leaves known loads alone when told so, but fills empty places", async () => {
    await give(); const [way] = await listSources(db, 1); await saveSource(db, 1, way.id, { newer: false });
    expect(await give({ headers: table.headers, rows: [["12.01.2027", "A1", "Pärnu", "Rīga", "20"]] })).toEqual({ added: 0, known: 1, changed: 0 });
    expect((await listLoads(db, 1))[1]).toMatchObject({ fromPlace: "Tartu", kg: 24350 });
  });
  it("knows a load again without a number or a truck, but keeps two equal loads of one table", async () => {
    const plain: Table = { headers: ["Date", "From", "To", "Netto"], rows: [["12.01.2027", "Tartu", "Narva", "24 000"], ["12.01.2027", "Tartu", "Narva", "24 000"], ["12.01.2027", "Tartu", "Rīga", "24 000"]] };
    expect(await give(plain)).toMatchObject({ added: 3 }); expect(await give(plain)).toMatchObject({ added: 0, known: 3 });
    expect(await give({ ...plain, rows: [["12.01.2027", "Pärnu", "Narva", "24 000"], ["12.01.2027", "", "", "24 000"]] })).toMatchObject({ added: 2, known: 0 });
  });
  it("keeps two sheets apart by their link", async () => {
    await give(table, { kind: "sheet", url: "https://a" }); await give({ ...table, rows: [["15.01.2027", "B1", "Tartu", "Rīga", "20"]] }, { kind: "sheet", url: "https://b" });
    expect((await listSources(db, 1)).map((s) => s.url).sort()).toEqual(["https://a", "https://b"]);
  });
  it("can be forgotten without losing loads, and only by its own company", async () => {
    await give(); const [way] = await listSources(db, 1);
    await removeSource(db, 2, way.id); expect(await listSources(db, 1)).toHaveLength(1);
    await removeSource(db, 1, way.id); expect(await listSources(db, 1)).toHaveLength(0); expect(await listLoads(db, 1)).toHaveLength(2);
  });
});

describe("company cards", () => {
  it.each([["code", "1234 5678", "12345678"], ["code", "LV40009999991", "LV40009999991"], ["code", "abc", null], ["phone", "+372 (000) 01-01", "+372 000 01 01"], ["phone", "call me", null], ["email", "a@b.ee", "a@b.ee"], ["email", "a@b", null], ["address", "  Näidise  1 ", "Näidise 1"]] as const)("%s %s", (k, raw, want) => expect(cleanCard(k, raw)).toBe(want));
  it("each register wants its own part", () => {
    const cards: Cards = new Map<string, Card>([["paper a", card], ["mill b", { ...card, phone: null }]]);
    expect(cardsMissing("KOTKAS", full, cards)).toEqual([{ name: "Mill B", keys: ["phone"] }, { name: "Trans C", keys: ["code", "address", "contact", "phone", "email"] }]);
    expect(cardsMissing("PISTRIK", full, cards)).toEqual([{ name: "Trans C", keys: ["code", "address"] }]);
  });
  it("one card opens every load of that company", async () => {
    await takeFromProgram(db, 1, null, [full, { ...full, ref: "2", receiver: "MILL B" }]);
    const ask = async () => listCardQuestions(await listLoads(db, 1));
    expect((await ask()).map((q) => [q.name.toLowerCase(), q.loads.length, q.registers.join()])).toEqual([["mill b", 2, "KOTKAS,APUS"], ["paper a", 2, "KOTKAS,APUS"], ["trans c", 2, "KOTKAS,APUS"]]);
    expect(stepOf((await listLoads(db, 1))[0])).toBe("waits");
    expect(await saveCard(db, 1, "Mill B", { ...card, email: "nobody" })).toEqual(["email"]); expect((await listCards(db, 1)).size).toBe(0);
    for (const n of ["Mill B", "Paper A", "Trans C"]) expect(await saveCard(db, 1, n, card)).toEqual([]);
    expect(await ask()).toEqual([]); expect((await listLoads(db, 1)).map(stepOf)).toEqual(["ready", "ready"]); expect((await listCards(db, 2)).size).toBe(0);
    await saveCard(db, 1, "Mill B", { phone: "" }); expect((await ask()).map((q) => q.keys)).toEqual([["phone"]]);
    expect(await listParties(db, 1, await listLoads(db, 1))).toMatchObject([{ key: "mill b", loads: 2, lacks: ["phone"] }, { lacks: [] }, { lacks: [] }]);
  });
  it("a list of companies fills the cards and keeps what it does not mention", async () => {
    await saveCard(db, 1, "Näidis Paber OÜ", { contact: "Old", phone: "+372 1111" });
    const t = await readTable("c.xlsx", new Uint8Array(fs.readFileSync("samples/practice-companies.xlsx")), COMPANY_LIST) as Table;
    const id = await startImport(db, 1, "c.xlsx", t, { what: "companies" }), f = (await getImport(db, 1, id))!;
    expect(f.matches.map((m) => m.field)).toEqual(["name", "code", "address", "contact", "phone", "email"]);
    expect(await finishImport(db, 1, id, [])).toBeNull(); expect(await finishCompanies(db, 2, id, ["name"])).toBeNull();
    expect(await finishCompanies(db, 1, id, ["name", "code", "address", null, "phone", "email"])).toEqual({ added: 10, known: 1, changed: 1 });
    expect((await listCards(db, 1)).get("naidis paber ou")).toMatchObject({ code: "00000101", contact: "Old", phone: "+372 000 0101" });
  });
});

describe("public business registers", () => {
  it("reads both answers and leaves out companies that are gone", () => {
    expect(fromEstonia({ status: "OK", data: [{ reg_code: 12345678, name: "Näidis OÜ", status: "R", legal_address: "Näidise 1", zip_code: "10001" }, { reg_code: 1, name: "Vana", status: "K" }] })).toEqual([{ country: "EE", name: "Näidis OÜ", code: "12345678", address: "Näidise 1, 10001" }]);
    expect(fromLatvia({ result: { records: [{ regcode: 40009999991, name: "SIA Paraugs", address: "Rīga", closed: "", terminated: null }, { regcode: 2, name: "Vecs", closed: "L" }] } })).toEqual([{ country: "LV", name: "SIA Paraugs", code: "40009999991", address: "Rīga" }]);
    expect(fromEstonia(null)).toEqual([]); expect(fromLatvia("x")).toEqual([]);
  });
  it("searches without the legal form, best name first, and survives one silent register", async () => {
    expect(searchName("OÜ „Näidis Paber”")).toBe("Näidis Paber"); expect(searchName("Paraugs, SIA")).toBe("Paraugs"); expect(searchName("Asula OÜ")).toBe("Asula");
    const get = vi.fn(async (url: string) => { if (url.includes("data.gov.lv")) throw new Error("silent"); return Response.json({ data: [{ reg_code: 1, name: "Näidis Paber Pluss OÜ" }, { reg_code: 2, name: "Näidis Paber OÜ" }] }); }) as unknown as typeof fetch;
    expect((await lookUpFirm("Näidis Paber OÜ", get))!.map((f) => f.code)).toEqual(["2", "1"]);
    expect(await lookUpFirm("X Y", vi.fn(async () => { throw new Error("silent"); }) as unknown as typeof fetch)).toBeNull();
  });
});

describe("registers", () => {
  it("one that is not used asks nothing and wants no loads", async () => {
    await takeFromProgram(db, 1, null, [{ ...full, truck: null }]);
    expect(countOpen(await listLoads(db, 1))).toBe(4); // the truck for APUS and three companies
    await saveOutlet(db, 1, "APUS", { how: "off" }); let [l] = await listLoads(db, 1);
    expect(l.registers).toEqual(["KOTKAS"]); expect(openIn(l)).toEqual([]);
    await saveOutlet(db, 1, "KOTKAS", { how: "off" }); [l] = await listLoads(db, 1); expect(stepOf(l)).toBe("none"); expect(countOpen([l])).toBe(0);
    await saveOutlet(db, 1, "KOTKAS", { done: ["install"] }); expect((await listOutlets(db, 1)).KOTKAS).toEqual({ how: "off", done: ["install"], recovery: {} }); expect((await listOutlets(db, 2)).KOTKAS.how).toBe("hand");
  });
  it("gives each register its own values", async () => {
    await saveCard(db, 1, "Mill B", card); await takeFromProgram(db, 1, null, [full]);
    const [l] = await listLoads(db, 1), cards = await listCards(db, 1), v = (r: "KOTKAS" | "APUS" | "PISTRIK") => Object.fromEntries(valuesFor(r, l, cards, LANGS.en, "en").map((x) => [x.key, x.value]));
    expect(v("KOTKAS")).toMatchObject({ kg: "24.35", "receiver.code": "00000101", "sender.code": "", fromCountry: "Estonia" }); expect(v("APUS").kg).toBe("24350"); expect(v("PISTRIK")["receiver.email"]).toBeUndefined();
  });
});

it("writes a short town name in full, on every way in", async () => {
  expect(clean("fromPlace", " TLN ")).toBe("Tallinn"); expect(clean("toPlace", "Rīga, Ganību dambis 5")).toBe("Rīga, Ganību dambis 5"); expect(clean("sender", "TLN")).toBe("TLN");
});

describe("PAKIS", () => {
  it("makes one line for each company and material, in the exact form", async () => {
    const box = { ...full, toCountry: "EE", toPlace: "Tallinn" };
    await takeFromProgram(db, 1, null, [box, { ...box, ref: "2", kg: 650 }, { ...box, ref: "3", wasteCode: "150102", kg: 18001 }, { ...box, ref: "4", sender: "Box Z", kg: 1000 }, { ...box, ref: "5", wasteCode: "150104" }, { ...box, ref: "6", kg: 243500 }, { ...box, ref: "7", wasteCode: "191201" }, { ...box, ref: "8", date: "2026-05-01" }]);
    const cards = new Map([["paper a", card], ["box z", { ...card, code: "00000102" }]]), all = await listLoads(db, 1);
    const half = pakisReport(all, 2027, cards, { "150101": "R3m" }); expect(half.ready).toBe(false); expect(half.left).toEqual({ open: 1, material: 1 });
    const done = pakisReport(all, 2027, cards, { "150101": "R3m", "150102": "R3m" }); expect(done.ready).toBe(true);
    expect(pakisFile(done)).toBe("\ufeffTõendi number;Aasta;PE registrikood;Pakendimaterjal;Taaskasutatud kogus (t);Taaskasutustoiming;Periood\r\n;2027;00000102;15 01 01;1,000;R3m;\r\n;2027;00000101;15 01 01;25,000;R3m;\r\n;2027;00000101;15 01 02;18,001;R3m;\r\n");
    expect(pakisReport(all, 2027, new Map(), { "150101": "R3m", "150102": "R3m" }).ready).toBe(false); expect(pakisReport([], 2027, cards, {}).ready).toBe(false);
  });
});

describe("keys", () => {
  it("open only their own door, only for their own company, until taken away", async () => {
    const secret = await makeKey(db, 1, "Office Excel", "table"); expect(secret).toMatch(/^lado_[\w-]{32}$/);
    expect(JSON.stringify(await db.execute(sql`select * from keys`))).not.toContain(secret.slice(5));
    expect((await listKeys(db, 1))[0]).toMatchObject({ name: "Office Excel", usedAt: null });
    expect(await openWith(db, secret, "table")).toEqual({ companyId: 1, sourceId: null, may: "table", keyId: expect.any(Number) }); expect((await listKeys(db, 1))[0].usedAt).not.toBeNull(); expect(await listKeys(db, 2)).toEqual([]);
    for (const [s, may] of [[secret, "take"], [secret, "give"], [secret.slice(0, -1), "table"], ["", "table"], [null, "table"]] as const) expect(await openWith(db, s, may)).toBeNull();
    const id = (await listKeys(db, 1))[0].id; await removeKey(db, 2, id); expect(await listKeys(db, 1)).toHaveLength(1);
    await removeKey(db, 1, id); expect(await openWith(db, secret, "table")).toBeNull();
  });
  it("a program that gives loads stands among the ways in", async () => {
    const who = await openWith(db, await makeKey(db, 1, "Weighbridge", "give"), "give");
    expect(await takeFromProgram(db, 1, who!.sourceId, [full, { ...full, ref: "2" }])).toMatchObject({ added: 2, known: 0, ids: [1, 2] });
    expect(await takeFromProgram(db, 1, who!.sourceId, [{ ...full, kg: 24000 }])).toMatchObject({ added: 0, known: 1, changed: 1, ids: [] });
    expect(await listSources(db, 1)).toMatchObject([{ kind: "program", name: "Weighbridge", total: 2, known: 1 }]);
  });
});

describe("the door for programs", () => {
  it("takes plain JSON", () => expect(takeLoads({ loads: [{ date: "2027-01-12", kg: 90, wasteCode: "15 01 01", truck: "412 bkt", ref: 5101, trailer: null }] })).toEqual({ loads: [load({ date: "2027-01-12", kg: 90, wasteCode: "150101", truck: "412 BKT", ref: "5101" })] }));
  it("names the load and the field that is wrong, and takes nothing", () => {
    const r = takeLoads([{ date: "2027-01-12" }, { date: "31.02.2027", weight: 1, kg: "24" }, {}, 5]) as { faults: { load: number; field: string | null }[] };
    expect(r.faults.map((f) => [f.load, f.field])).toEqual([[1, "date"], [1, "weight"], [1, "kg"], [1, null], [2, null], [3, null]]);
    for (const bad of [null, "x", {}, { loads: [] }, { loads: Array(501).fill({ kg: 1 }) }]) expect(takeLoads(bad)).toHaveProperty("faults");
  });
  it("gives a load with its companies and what is missing", async () => {
    await saveCard(db, 1, "Mill B", card); await takeFromProgram(db, 1, null, [full]); const [l] = await listLoads(db, 1), cards = await listCards(db, 1);
    const out = giveLoad(l, cards); expect(out).toMatchObject({ id: l.id, kg: 24350, companies: { receiver: { name: "Mill B", code: "00000101" }, sender: { name: "Paper A", code: null } }, registers: { APUS: { step: "waits", number: null } } });
    expect((out.registers as Record<string, { missing: string[] }>).APUS.missing).toContain("sender.code");
    await saveRecord(db, 1, l.id, "APUS", "LV-1"); const [sent] = await listLoads(db, 1); expect(stepFor("APUS", sent)).toBe("sent"); expect(giveLoad(sent, cards).registers).toMatchObject({ APUS: { step: "sent", number: "LV-1", missing: [] } });
  });
  it("describes itself: every field, every reference", () => {
    const d = openapi(), all = JSON.stringify(d); expect(Object.keys(d.components.schemas.Load.properties)).toEqual([...FIELD_KEYS]);
    for (const [, name] of all.matchAll(/#\/components\/schemas\/(\w+)/g)) expect(d.components.schemas).toHaveProperty(name);
  });
});

it("Excel files carry real dates and numbers, and no formulas", async () => {
  const { allLoadsFile, liveTable, registerFile } = await import("@/app/files");
  await takeFromProgram(db, 1, null, [{ ...full, sender: '=1+1,"x"' }]); const all = await listLoads(db, 1), cards = await listCards(db, 1);
  const read = async (r: Response) => (await readXlsxFile(Buffer.from(await r.arrayBuffer())))[0].data;
  const [, row] = await read(await allLoadsFile(all, LANGS.en, "en")); expect(row[0]).toEqual(new Date("2027-01-12T00:00:00Z")); expect(row).toContain(24350); expect(row).toContain('=1+1,"x"');
  const [head, one] = await read(await registerFile("KOTKAS", all, cards, LANGS.ru, "ru")); expect(one[head.indexOf("Вес, тонны")]).toBe(24.35);
  expect(liveTable(all, LANGS.en, "en").split("\r\n")[1]).toMatch(/^2027-01-12,1,"'=1\+1,""x""",Tartu,Estonia,/);
});
