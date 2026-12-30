import fs from "node:fs";
import { sql } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { readTable } from "@/core/read";
import { open, type Db } from "@/db/open";
import { addLoad, confirmValue, finishImport, getImport, known, listLoads, listQuestions, prepareQuestion, removeImport, saveLoad, saveRecord, startImport } from "@/db/work";
import type { Table } from "@/core/match";
import { changes } from "@/db/schema";

let db: Db;
beforeAll(async () => { db = await open("memory"); }, 30_000);
beforeEach(async () => { await db.execute(sql`truncate loads, imports, records, changes, memory, sources, parties, outlets, keys, papers, paper_files, prefs, rules restart identity cascade`); });

const file: Table = {
  headers: ["Loading date", "PAS", "Supplier", "Place of loading", "Buyer", "Destination", "Material", "Waste code", "Netto, t", "Carrier", "Truck No", "Remark"],
  rows: [
    ["2027-01-12", "1", "Paper A", "Tallinn", "Mill B", "Tartu", "Cardboard", "15 01 01", "24,35", "Trans C", "412 bkt", "ok"],
    ["2027-01-13", "2", "Paper A", "Tallinn", "Mill B", "Kivilinn", "Film", null, 23.12, "Trans C", "412 BKT", ""],
    ["2027-01-14", "3", "Paper A", "Tallinn", "Mill W", "Warszawa", "Film", "15 01 02", 243.5, "Trans C", "530 LMC", ""],
    [null, null, null, null, null, null, null, null, 290.97, null, null, null],
  ],
};
const give = async (t = file, company = 1) => { const id = await startImport(db, company, "log.xlsx", t); const f = await getImport(db, company, id); return { id, res: await finishImport(db, company, id, f!.matches.map((m) => m.field)) }; };

describe("a file", () => {
  it("becomes loads, without the total row", async () => {
    expect((await give()).res).toEqual({ added: 3, known: 0, changed: 0 });
    const all = await listLoads(db, 1);
    expect(all.map((l) => l.ref)).toEqual(["3", "2", "1"]);
    expect(all[2]).toMatchObject({ date: "2027-01-12", fromCountry: "EE", toCountry: "EE", wasteCode: "150101", kg: 24350, truck: "412 BKT" });
    expect(all[1]).toMatchObject({ toCountry: null, wasteCode: null, kg: 23120 });
  });
  it("given twice adds nothing, but fills empty places", async () => {
    await give();
    const again: Table = { ...file, rows: file.rows.map((r) => [...r]) }; again.rows[1][7] = "15 01 02";
    expect((await give(again)).res).toEqual({ added: 0, known: 3, changed: 1 });
    expect((await listLoads(db, 1))[1].wasteCode).toBe("150102");
  });
  it("given again with a new weight, the newer file wins, but not over an answer typed here", async () => {
    await give(); const [l3, , l1] = await listLoads(db, 1);
    await confirmValue(db, 1, l3.id, "kg"); await saveLoad(db, 1, l1.id, { kg: "24 000" });
    const again: Table = { ...file, rows: file.rows.map((r) => [...r]) }; again.rows[0][8] = "25"; again.rows[2][8] = 21.5;
    expect((await give(again)).res).toEqual({ added: 0, known: 3, changed: 1 });
    const all = await listLoads(db, 1); expect(all[2].kg).toBe(24000); expect(all[0]).toMatchObject({ kg: 21500, confirmed: [], byHand: [] });
    expect((await db.select().from(changes)).at(-1)).toMatchObject({ loadId: l3.id, field: "kg", before: "243500", after: "21500" });
  });
  it("cannot be finished twice, thrown away afterwards, or touched by another company", async () => {
    const { id } = await give();
    const f = file.headers.map(() => null);
    expect(await finishImport(db, 1, id, f)).toBeNull();
    await removeImport(db, 1, id); expect(await getImport(db, 1, id)).not.toBeNull();
    const other = await startImport(db, 1, "x.xlsx", file);
    expect(await getImport(db, 2, other)).toBeNull(); expect(await finishImport(db, 2, other, f)).toBeNull();
    await removeImport(db, 2, other); expect(await getImport(db, 1, other)).not.toBeNull();
    await removeImport(db, 1, other); expect(await getImport(db, 1, other)).toBeNull();
  });
  it("remembers a column a person explained, per company", async () => {
    const t: Table = { headers: ["Kuupäev", "Q7"], rows: [["12.01.2027", "Trans C"]] };
    const id = await startImport(db, 1, "a.csv", t);
    await finishImport(db, 1, id, ["date", "carrier"]);
    const field = async (c: number) => (await getImport(db, c, await startImport(db, c, "b.csv", t)))!.matches[1];
    expect(await field(1)).toEqual({ field: "carrier", how: "remembered" }); expect((await field(2)).field).toBeNull();
  });
});

describe("answers", () => {
  it("asks the route first and learns the country of a place", async () => {
    const more: Table = { ...file, rows: [...file.rows, ["2027-01-15", "4", "Paper A", "Tallinn", "Mill B", "Kivilinn", "Film", "15 01 02", 20, "Trans C", "412 BKT", ""]] };
    await give(more);
    const all = await listLoads(db, 1), qs = listQuestions(all);
    expect(qs.map((q) => `${q.load.ref} ${q.field} ${q.why}`)).toEqual(["2 toCountry missing", "2 wasteCode missing", "3 kg heavy", "4 toCountry missing"]);
    expect((await prepareQuestion(db, 1, all, qs[0])).alsoFills).toBe(1);
    expect(await saveLoad(db, 1, qs[0].load.id, { toCountry: "EE" })).toEqual([]);
    expect((await listLoads(db, 1)).filter((l) => l.toPlace === "Kivilinn").map((l) => l.toCountry)).toEqual(["EE", "EE"]);
    await addLoad(db, 1, { toPlace: "kivilinn", date: "2027-01-16" });
    expect((await listLoads(db, 1))[0].toCountry).toBe("EE");
  });
  it("shows what the file said when it could not be read", async () => {
    await give({ ...file, rows: [["31.02.2027", ...file.rows[0].slice(1)]] });
    const all = await listLoads(db, 1), [q] = listQuestions(all);
    expect(q.field).toBe("date"); expect((await prepareQuestion(db, 1, all, q)).inFile).toBe("31.02.2027");
  });
  it("saves nothing when something typed cannot be understood", async () => {
    await give(); const [l] = await listLoads(db, 1);
    expect(await saveLoad(db, 1, l.id, { truck: "999 ZZZ", wasteCode: "paper" })).toEqual(["wasteCode"]);
    expect((await listLoads(db, 1))[0].truck).toBe("530 LMC");
  });
  it("keeps who-changed-what and drops a confirmation when the value changes", async () => {
    await give(); const [l] = await listLoads(db, 1);
    await confirmValue(db, 1, l.id, "kg"); expect((await listLoads(db, 1))[0].confirmed).toEqual(["kg"]);
    await saveLoad(db, 1, l.id, { kg: "24 350" });
    expect((await listLoads(db, 1))[0]).toMatchObject({ kg: 24350, confirmed: [], byHand: ["kg"] });
    expect((await db.select().from(changes)).map((c) => [c.field, c.before, c.after])).toEqual([["kg", "243500", "confirmed"], ["kg", "243500", "24350"]]);
  });
  it("90 kg typed by hand stays 90 kg", async () => { const r = await addLoad(db, 1, { date: "12.01.2027", kg: "90" }); expect(r).toHaveProperty("id"); expect((await listLoads(db, 1))[0].kg).toBe(90); });
  it("refuses an empty or unreadable load by hand", async () => { expect(await addLoad(db, 1, {})).toEqual({ bad: ["date"] }); expect(await addLoad(db, 1, { date: "soon" })).toEqual({ bad: ["date"] }); });
});

describe("register numbers", () => {
  it("are kept once per register and can be taken back", async () => {
    await give(); const id = (await listLoads(db, 1))[2].id;
    await saveRecord(db, 1, id, "PISTRIK", " PI-1 "); await saveRecord(db, 1, id, "PISTRIK", "PI-2");
    expect((await listLoads(db, 1))[2].records).toEqual({ PISTRIK: "PI-2" });
    await saveRecord(db, 1, id, "PISTRIK", ""); expect((await listLoads(db, 1))[2].records).toEqual({});
  });
  it("one company never sees or changes another's loads", async () => {
    await give(); const id = (await listLoads(db, 1))[0].id;
    expect(await listLoads(db, 2)).toEqual([]); expect(await saveLoad(db, 2, id, { truck: "X" })).toBeNull();
    await saveRecord(db, 2, id, "APUS", "9"); await confirmValue(db, 2, id, "kg");
    expect((await listLoads(db, 1))[0]).toMatchObject({ records: {}, confirmed: [], truck: "530 LMC" });
  });
});

it("knows the names used most", async () => { await give(); expect(known(await listLoads(db, 1), "receiver")).toEqual(["Mill B", "Mill W"]); });

describe("reading", () => {
  const csv = (s: string, enc: BufferEncoding = "utf8") => new Uint8Array(Buffer.from(s, enc));
  it("reads CSV with semicolons and an old Cyrillic alphabet", async () => {
    expect(await readTable("a.csv", csv("Loading date;Netto\n12.01.2027;24,35\n"))).toEqual({ headers: ["Loading date", "Netto"], rows: [["12.01.2027", "24,35"]] });
    const old = new Uint8Array([0xc4, 0xe0, 0xf2, 0xe0, 0x3b, 0xc2, 0xe5, 0xf1, 0x0a, 0x31, 0x32, 0x2e, 0x30, 0x31, 0x2e, 0x32, 0x37, 0x3b, 0x32, 0x34]);
    expect(await readTable("b.csv", old)).toMatchObject({ headers: ["Дата", "Вес"] });
  });
  it("says why a file cannot be read", async () => {
    expect(await readTable("a.pdf", csv("%PDF"))).toBe("broken"); expect(await readTable("a.doc", csv("text"))).toBe("notTable"); expect(await readTable("a.xls", new Uint8Array([0xd0, 0xcf, 0x11]))).toBe("oldExcel");
    expect(await readTable("a.xlsx", new Uint8Array([0x50, 0x4b, 3, 4, 0]))).toBe("broken"); expect(await readTable("a.csv", csv("1;2\n3;4"))).toBe("noHeadings"); expect(await readTable("a.csv", csv("Date;Netto\n"))).toBe("noRows");
  });
  it.runIf(fs.existsSync("samples/practice-table.xlsx"))("reads the practice Excel file", async () => { const t = await readTable("p.xlsx", new Uint8Array(fs.readFileSync("samples/practice-table.xlsx"))); expect(t).toMatchObject({ headers: expect.arrayContaining(["Loading date", "Netto, t"]) }); });
});
