import fs from "node:fs";
import { eq, sql } from "drizzle-orm";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { byScales, questionsFor, suggest } from "@/core/check";
import { emptyLoad, type LoadValues } from "@/core/fields";
import { annexWarning, crossesBorder, extraFor, sidesOf, tonnes } from "@/core/forms";
import { openMail, tablesIn } from "@/core/mail";
import { certain, differences, kindOf, likely, mayShowPrices, type Found } from "@/core/paper";
import { question, SCHEMA, understand } from "@/core/reader";
import { apply, offer } from "@/core/rules";
import { PICTURES, sortOf } from "@/core/sniff";
import { group } from "@/core/totals";
import { takeFile } from "@/db/door";
import { open, type Db } from "@/db/open";
import { listBin, putBack, throwPaper } from "@/db/bin";
import { addPaper, freePaper, getPaper, getPaperFile, getPrefs, listPapers, papersOf, papersToSettle, placeWaiting, savePrefs, settlePaper } from "@/db/papers";
import { mayRead, readerInEurope, readerReady, readPaper, readWaiting } from "@/db/reading";
import { changes, invoices, loads, papers, reads } from "@/db/schema";
import { addLoad, finishImport, getImport, listLoads, listRules, removeRule, saveExtra, saveLoad, saveRule, startImport } from "@/db/work";

let db: Db;
beforeAll(async () => { db = await open("memory"); }, 30_000);
beforeEach(async () => { await db.execute(sql`truncate loads, imports, records, changes, memory, sources, parties, outlets, keys, papers, paper_files, bin, prefs, rules, reads restart identity cascade`); });
afterEach(() => vi.unstubAllEnvs());

const load = (set: Partial<LoadValues>): LoadValues => ({ ...emptyLoad(), ...set });
const utf = (s: string) => new TextEncoder().encode(s);
const jpeg = (n = 1) => new Uint8Array([0xff, 0xd8, 0xff, 0xe0, n, 1, 2, 3]);
const read = (values: Record<string, string>, sure = true): Found => ({ by: "service", values: Object.fromEntries(Object.entries(values).map(([f, value]) => [f, { value, quote: value, sure }])) });
const add = async (typed: Record<string, string>, company = 1) => { const r = await addLoad(db, company, typed); if ("bad" in r) throw new Error(`cannot add: ${r.bad}`); return r.id; };
const one = async (id: number, company = 1) => (await listLoads(db, company)).find((l) => l.id === id)!;

describe("somebody who only looks at loads", () => {
  it("opens notes, Annex VII and weight tickets, but no invoice and nothing that may be one", async () => {
    const loadId = await add({ ref: "A" }), ids: Record<string, number> = {}; let n = 0;
    for (const name of ["cmr.jpg", "annex vii.jpg", "weighing.jpg", "invoice.jpg", "счёт 12.jpg", "IMG_2041.jpg"]) { const p = await addPaper(db, 1, { name, type: "image/jpeg", bytes: jpeg(++n) }); ids[name] = p.id; await settlePaper(db, 1, p.id, loadId, {}); }
    const open = ["cmr.jpg", "annex vii.jpg", "weighing.jpg"].map((x) => ids[x]).sort();
    expect((await listPapers(db, 1, false)).map((p) => p.id).sort()).toEqual(open); expect((await papersOf(db, 1, loadId, false)).map((p) => p.id).sort()).toEqual(open); expect(await papersOf(db, 1, loadId)).toHaveLength(6);
    for (const id of Object.values(ids)) { expect(!!(await getPaper(db, 1, id, false))).toBe(open.includes(id)); expect(await getPaper(db, 2, id, false)).toBeNull(); }
    // A note or an Annex VII that also shows prices is closed too: the kind is only a guess.
    for (const [name, words] of [["cmr and invoice.jpg", ""], ["Lisa VII arve.jpg", ""], ["cmr 2.jpg", "Consignment note. Total 1 250,00 EUR"], ["cmr 3.jpg", "Накладная. Счёт на оплату"], ["ticket weighing.jpg", "IBAN EE471000001020145685"]]) { const p = await addPaper(db, 1, { name, type: "image/jpeg", bytes: jpeg(++n) }); await db.update(papers).set({ words }).where(eq(papers.id, p.id)); expect(await getPaper(db, 1, p.id, false), name).toBeNull(); expect(await getPaper(db, 1, p.id)).not.toBeNull(); }
    expect((await listPapers(db, 1, false)).map((p) => p.id).sort()).toEqual(open); expect((await papersToSettle(db, 1, false))).toHaveLength(0);
    for (const word of ["Eurotrans", "Europark", "private", "carve"]) expect(mayShowPrices(`CMR ${word}`), word).toBe(false);
    // A paper an invoice was made from stays closed, whatever its name says.
    await db.insert(invoices).values({ companyId: 1, source: "file", way: "in", number: "7", paperId: ids["cmr.jpg"] } as typeof invoices.$inferInsert);
    expect(await getPaper(db, 1, ids["cmr.jpg"], false)).toBeNull(); expect(await getPaper(db, 1, ids["cmr.jpg"])).not.toBeNull();
  });
  it("is asked about in one place, so that no page forgets it", () => {
    const files = (fs.readdirSync("src/app", { recursive: true }) as string[]).filter((f) => /\.tsx?$/.test(f)).map((f) => f.replaceAll("\\", "/"));
    const direct = files.filter((f) => /import \{[^}]*\b(getPaper|listPapers|papersOf|papersToSettle)\b[^}]*\} from "@\/db\/papers"/.test(fs.readFileSync(`src/app/${f}`, "utf8")));
    expect(direct.sort()).toEqual(["actions.ts", "session.ts"]);
  });
});

describe("what a file is", () => {
  it("is told by its first bytes, not by its name", () => {
    expect(sortOf("note.pdf", jpeg())).toBe("jpeg");
    // Dressed up as a picture: only a real picture may come through a driver's link.
    for (const fake of [`<?xml `+`  WEBP version="1.0"?><Invoice/>`, `<Invoice WEBP="1"/>`, "date;okWEBP;kg"]) expect(Object.hasOwn(PICTURES, sortOf("", utf(fake))), fake).toBe(false);
    expect(sortOf("", new Uint8Array([...utf("RIFF"), 1, 2, 3, 4, ...utf("WEBPVP8 ")]))).toBe("webp");
    expect(sortOf("x", new Uint8Array([0x89, 0x50, 0x4e, 0x47]))).toBe("png");
    expect(sortOf("x.jpg", utf("%PDF-1.7"))).toBe("pdf");
    expect(sortOf("IMG_1.HEIC", new Uint8Array([0, 0, 0, 24, ...utf("ftypheic")]))).toBe("heic");
    expect(sortOf("a.eml", utf("From: a@example.com\r\nSubject: Loads\r\n\r\nHello"))).toBe("eml");
    expect(sortOf("a.csv", utf("Date;Weight\n1;2"))).toBe("table");
    expect(sortOf("a.csv", utf("Date: x\nfrom: y"))).toBe("table");
  });
  it("and the kind of paper by the words", () => {
    expect(kindOf("CMR_5103.pdf")).toBe("note");
    expect(kindOf("scan.pdf", "ANNEX VII Information accompanying")).toBe("annex");
    expect(kindOf("Kaalukaart 12")).toBe("ticket");
    expect(kindOf("Счет 14")).toBe("invoice");
    expect(kindOf("IMG_0001.jpg")).toBe("other");
  });
});

describe("a letter", () => {
  const table = `<table><tr><th>Loading date</th><th>Truck</th><th>Net weight, kg</th></tr><tr><td>12.01.2027</td><td>412 BKT</td><td>24&nbsp;350</td></tr></table>`;
  it("gives its tables, also from inside a table made for looks", () => {
    expect(tablesIn(`<table><tr><td>${table}</td></tr></table>`)).toEqual([[["Loading date", "Truck", "Net weight, kg"], ["12.01.2027", "412 BKT", "24 350"]]]);
  });
  const eml = (parts: string) => utf(`From: a@example.com\r\nTo: b@example.com\r\nSubject: Loads of January\r\nMIME-Version: 1.0\r\nContent-Type: multipart/mixed; boundary="xx"\r\n\r\n${parts}--xx--\r\n`);
  const html = `--xx\r\nContent-Type: text/html; charset=utf-8\r\n\r\n<p>Hello</p>${table}\r\n`;
  const photo = `--xx\r\nContent-Type: image/jpeg\r\nContent-Disposition: attachment; filename="CMR 5103.jpg"\r\nContent-Transfer-Encoding: base64\r\n\r\n${Buffer.from([...jpeg(), ...new Uint8Array(4000)]).toString("base64").replace(/.{76}/g, "$&\r\n")}\r\n`;
  const logo = `--xx\r\nContent-Type: image/png\r\nContent-Disposition: inline; filename="logo.png"\r\nContent-Transfer-Encoding: base64\r\n\r\n${Buffer.from([0x89, 0x50, 0x4e, 0x47, ...new Uint8Array(9000)]).toString("base64").replace(/.{76}/g, "$&\r\n")}\r\n`;
  it("is opened with the files in it, without logos", async () => {
    const m = await openMail("eml", eml(html + photo + logo));
    expect(m?.subject).toBe("Loads of January");
    expect(m?.files.map((f) => f.name)).toEqual(["CMR 5103.jpg"]);
  });
  it("goes through the one door part by part", async () => {
    const out = await takeFile(db, 1, "letter.eml", eml(html + photo));
    expect(out).toMatchObject([{ name: "Loads of January", what: "table", counts: null }, { name: "CMR 5103.jpg", what: "paper", settled: false }]);
  });
  it("with words only is a paper itself", async () => {
    const [r] = await takeFile(db, 1, "letter.eml", eml(`--xx\r\nContent-Type: text/plain\r\n\r\nThe load 5103 leaves on Monday with the truck 412 BKT.\r\n`));
    expect(r).toMatchObject({ what: "paper", loadId: null });
    expect(new TextDecoder().decode((await getPaperFile(db, 1, 1))!.bytes)).toContain("5103 leaves on Monday");
  });
  it("that is not a letter is refused, not a crash", async () => {
    expect(await openMail("msg", new Uint8Array([0xd0, 0xcf, 1, 2]))).toBeNull();
    expect(await takeFile(db, 1, "x.jpg", new Uint8Array())).toMatchObject([{ what: "no", why: "empty" }]);
  });
});

describe("which load a paper belongs to", () => {
  const a = { id: 1, ...load({ ref: "5103", date: "2027-01-05", truck: "087 RSN", kg: 18640 }) }, b = { id: 2, ...load({ ref: "5104", date: "2027-01-05", truck: "412 BKT", kg: 21900 }) }, y = { id: 3, ...load({ ref: "2027" }) };
  it("a number of one load is enough", () => {
    expect(certain("CMR_5103_signed.pdf", null, [a, b])?.id).toBe(1);
    expect(certain("scan 5103 5104.pdf", null, [a, b])).toBeNull();
  });
  it("a year is not a number of a load", () => expect(certain("scan 2027-01-05.pdf 2027", null, [y])).toBeNull());
  it("other likenesses are only offered", () => {
    expect(certain("IMG.jpg", read({ truck: "087RSN", date: "2027-01-05" }), [a, b])).toBeNull();
    expect(likely("IMG.jpg", read({ truck: "087RSN", date: "2027-01-05" }), [a, b]).map((x) => [x.load.id, x.clues])).toEqual([[1, ["truck", "date"]]]);
  });
  it("an unsure number does not decide", () => expect(certain("IMG.jpg", read({ ref: "5103" }, false), [a, b])).toBeNull());
  it("differences: another weight and an empty place, but not another way to write a name", () => {
    const l = load({ kg: 18640, sender: "Näidis Kile OÜ", material: "LDPE" });
    expect(differences(read({ kg: "18460", sender: "NÄIDIS KILE, OÜ", material: "Film", ticket: "W-1" }), l).map((d) => [d.field, d.table])).toEqual([["kg", "18640"], ["ticket", null]]);
  });
});

describe("papers in the table", () => {
  it("find their load by the number in the name and are not taken twice", async () => {
    const id = await add({ ref: "5103", kg: "18 640" });
    const [r] = await takeFile(db, 1, "CMR 5103.jpg", jpeg());
    expect(r).toMatchObject({ what: "paper", loadId: id, settled: true, again: false });
    expect(await takeFile(db, 1, "copy.jpg", jpeg())).toMatchObject([{ again: true, loadId: id }]);
    expect(await listPapers(db, 1)).toHaveLength(1);
    expect(await listPapers(db, 2)).toHaveLength(0);
  });
  it("a different weight is asked about, and a person's answer goes into the table with its history", async () => {
    const id = await add({ ref: "5103", kg: "18 640" });
    const p = await addPaper(db, 1, { name: "x.jpg", type: "image/jpeg", bytes: jpeg(), found: read({ ref: "5103", gross: "33480", tare: "15020" }) });
    expect(p).toMatchObject({ loadId: id, settled: false });
    // The net weight follows from the scales.
    expect((await getPaper(db, 1, p.id))!.found!.values.kg?.value).toBe("18460");
    expect(await settlePaper(db, 1, p.id, id, { kg: "abc" })).toEqual({ bad: ["kg"] });
    expect(await settlePaper(db, 1, p.id, id, { kg: "18460", gross: "33 480", tare: "15 020" }, "ticket")).toEqual({ loadId: id });
    expect(await one(id)).toMatchObject({ kg: 18460, gross: 33480, tare: 15020 });
    expect((await getPaper(db, 1, p.id))).toMatchObject({ settled: true, kind: "ticket" });
    expect((await db.select().from(changes).where(eq(changes.field, "kg")))[0]).toMatchObject({ before: "18640", after: "18460", by: "paper" });
  });
  it("can start a new load, be freed and thrown away", async () => {
    const p = await addPaper(db, 1, { name: "x.jpg", type: "image/jpeg", bytes: jpeg() });
    const r = await settlePaper(db, 1, p.id, "new", { date: "05.01.2027", material: "Film" });
    expect(r).toMatchObject({ loadId: expect.any(Number) });
    await freePaper(db, 2, p.id); expect((await getPaper(db, 1, p.id))!.settled).toBe(true);
    await freePaper(db, 1, p.id); expect(await papersToSettle(db, 1)).toHaveLength(1);
    expect(await throwPaper(db, 2, p.id, "me")).toBe(false); expect(await listPapers(db, 1)).toHaveLength(1);
    expect(await throwPaper(db, 1, p.id, "me")).toBe(true); expect(await getPaperFile(db, 1, p.id)).toBeNull(); expect(await papersToSettle(db, 1)).toEqual([]);
    expect(await listLoads(db, 1)).toHaveLength(1);
  });
  it("wait in the bin and come back as they were, for their own company only", async () => {
    const loadId = await add({ ref: "A" }), p = await addPaper(db, 1, { name: "x.jpg", type: "image/jpeg", bytes: jpeg(7) }); await settlePaper(db, 1, p.id, loadId, {}); const was = await getPaper(db, 1, p.id);
    await throwPaper(db, 1, p.id, "me@x.ee"); const [b] = await listBin(db, 1, ["paper"]); expect(b).toMatchObject({ what: "paper", name: "x.jpg", who: "me@x.ee" });
    expect(await listBin(db, 2, ["paper"])).toEqual([]); expect(await listBin(db, 1, ["invoice"])).toEqual([]); expect(await putBack(db, 2, b.id, ["paper"], "me")).toBeNull(); expect(await putBack(db, 1, b.id, ["invoice"], "me")).toBeNull();
    expect(await putBack(db, 1, b.id, ["paper"], "me")).toEqual({ what: "paper", id: p.id }); expect(await getPaper(db, 1, p.id)).toEqual(was); expect([...(await getPaperFile(db, 1, p.id))!.bytes]).toEqual([...jpeg(7)]); expect(await listBin(db, 1, ["paper"])).toEqual([]);
  });
  it("ask for their load again when it is gone meanwhile, and are not doubled", async () => {
    const loadId = await add({ ref: "A" }), p = await addPaper(db, 1, { name: "x.jpg", type: "image/jpeg", bytes: jpeg(7) }); await settlePaper(db, 1, p.id, loadId, {}); await throwPaper(db, 1, p.id, "me"); await db.delete(loads).where(eq(loads.id, loadId));
    await putBack(db, 1, (await listBin(db, 1, ["paper"]))[0].id, ["paper"], "me"); expect(await getPaper(db, 1, p.id)).toMatchObject({ loadId: null, settled: false });
    await throwPaper(db, 1, p.id, "me"); await addPaper(db, 1, { name: "again.jpg", type: "image/jpeg", bytes: jpeg(7) }); expect(await putBack(db, 1, (await listBin(db, 1, ["paper"]))[0].id, ["paper"], "me")).toBe("there"); expect(await listPapers(db, 1)).toHaveLength(1); expect(await listBin(db, 1, ["paper"])).toEqual([]);
  });
  it("leave the bin for good after thirty days", async () => {
    const p = await addPaper(db, 1, { name: "x.jpg", type: "image/jpeg", bytes: jpeg(7) }); await throwPaper(db, 1, p.id, "me"); await db.execute(sql`update bin set at = now() - interval '29 days'`); expect(await listBin(db, 1, ["paper"])).toHaveLength(1);
    await db.execute(sql`update bin set at = now() - interval '31 days'`); expect(await listBin(db, 1, ["paper"])).toEqual([]);
  });
  it("wait for a load that comes later", async () => {
    await addPaper(db, 1, { name: "CMR 7001.jpg", type: "image/jpeg", bytes: jpeg() });
    expect(await placeWaiting(db, 1)).toBe(0);
    const id = await add({ ref: "7001", kg: "20 000" });
    expect(await placeWaiting(db, 1)).toBe(1);
    expect((await listPapers(db, 1))[0]).toMatchObject({ loadId: id, settled: true });
  });
  it("of another company never touch a load", async () => {
    const id = await add({ ref: "5103" }, 2);
    expect(await addPaper(db, 1, { name: "5103.jpg", type: "image/jpeg", bytes: jpeg(), loadId: id })).toMatchObject({ loadId: null });
    const p = (await listPapers(db, 1))[0];
    expect(await settlePaper(db, 1, p.id, id, { kg: "1 000" })).toBeNull();
    expect((await one(id, 2)).kg).toBeNull();
  });
  it("a PDF with a list is a table, a PDF without one is a paper", async () => {
    expect(await takeFile(db, 1, "list.pdf", new Uint8Array(fs.readFileSync("samples/practice-list.pdf")))).toMatchObject([{ what: "table" }]);
  });
  it("a known table goes straight in only when asked to", async () => {
    const csv = utf("Date;Our no;Truck;Net kg\n12.01.2027;9001;412 BKT;24350"), again = utf("Date;Our no;Truck;Net kg\n13.01.2027;9002;412 BKT;24350"), other = utf("Date;Our no;Truck;Net kg;Strange\n14.01.2027;9003;412 BKT;24350;x");
    const [first] = await takeFile(db, 1, "scale.csv", csv, { straight: true });
    expect(first).toMatchObject({ what: "table", counts: null });
    if (first.what !== "table") return;
    await finishImport(db, 1, first.id, (await getImport(db, 1, first.id))!.matches.map((m) => m.field));
    expect(await takeFile(db, 1, "scale.csv", again)).toMatchObject([{ counts: null }]);
    expect(await takeFile(db, 1, "scale.csv", again, { straight: true })).toMatchObject([{ counts: { added: 1 } }]);
    expect(await takeFile(db, 1, "scale.csv", other, { straight: true })).toMatchObject([{ counts: null }]);
  });
});

describe("the reading service", () => {
  const answer = (o: object) => ({ status: "completed", output: [{ type: "reasoning" }, { type: "message", content: [{ type: "output_text", text: JSON.stringify(o) }] }] });
  const said = answer({ kind: "note", ref: { value: "5103", quote: "No 5103", sure: true }, kg: { value: "18,46 t", quote: "18,46 t", sure: true }, date: { value: "2027-13-45", quote: "?", sure: true }, truck: { value: null, quote: null, sure: false } });
  it("is asked for one paper, keeps nothing on our order, and may answer only in the form", () => {
    const q = question({ name: "a.jpg", type: "image/jpeg", bytes: jpeg() });
    expect(q).toMatchObject({ store: false, text: { format: { strict: true } } });
    expect(q.input[0].content[1]).toMatchObject({ type: "input_image", detail: "high" });
    expect(SCHEMA.required).toEqual(Object.keys(SCHEMA.properties));
    expect(question({ name: "a", type: "application/pdf", bytes: utf("%PDF") }).input[0].content[1]).toMatchObject({ type: "input_file" });
  });
  it("only values the table can hold are taken", () => {
    const r = understand(said)!;
    expect(r.kind).toBe("note");
    expect(Object.fromEntries(Object.entries(r.found.values).map(([f, v]) => [f, v.value]))).toEqual({ ref: "5103", kg: "18460" });
    for (const bad of [null, {}, { status: "incomplete", output: [] }, { status: "completed", output: [{ type: "message", content: [{ type: "output_text", text: "sorry" }] }] }]) expect(understand(bad)).toBeNull();
  });
  const go = (body: unknown, status = 200) => vi.fn(async () => Response.json(body as object, { status })) as unknown as typeof fetch & ReturnType<typeof vi.fn>;
  it("gets nothing until the company has agreed and a key is there", async () => {
    await addPaper(db, 1, { name: "x.jpg", type: "image/jpeg", bytes: jpeg() });
    const f = go(said);
    vi.stubEnv("OPENAI_API_KEY", "");
    expect(readerReady()).toBe(false);
    await savePrefs(db, 1, { reader: true }); await readWaiting(db, 1, f);
    vi.stubEnv("OPENAI_API_KEY", "test"); await savePrefs(db, 1, { reader: false }); await readWaiting(db, 1, f);
    expect(f).not.toHaveBeenCalled();
    expect(await getPrefs(db, 1)).toMatchObject({ reader: false, readerSince: null });
  });
  it("goes to no strange address", () => {
    vi.stubEnv("OPENAI_API_KEY", "test");
    for (const [a, ok, eu] of [["https://api.openai.com/v1", true, false], ["https://eu.api.openai.com/v1/", true, true], ["https://api.openai.com.evil.example/v1", false, false], ["http://localhost:1", false, false]] as const) { vi.stubEnv("OPENAI_BASE_URL", a); expect([readerReady(), readerInEurope()]).toEqual([ok, eu]); }
  });
  it("puts a paper to its load and asks about the weight", async () => {
    vi.stubEnv("OPENAI_API_KEY", "test"); vi.stubEnv("OPENAI_BASE_URL", "");
    const id = await add({ ref: "5103", kg: "18 640" }); await savePrefs(db, 1, { reader: true });
    await addPaper(db, 1, { name: "IMG_1.jpg", type: "image/jpeg", bytes: jpeg() });
    await addPaper(db, 1, { name: "5103.jpg", type: "image/jpeg", bytes: jpeg(2) });
    const f = go(said); await readWaiting(db, 1, f); await readWaiting(db, 1, f);
    // The second one was put to its load by its name alone, and the reading still finds the other weight.
    expect(f).toHaveBeenCalledTimes(2);
    for (const p of await listPapers(db, 1)) expect(p).toMatchObject({ loadId: id, settled: false, kind: "note" });
    expect(f.mock.calls[0][0]).toBe("https://api.openai.com/v1/responses");
  });
  it("trouble is written down and not repeated by itself", async () => {
    vi.stubEnv("OPENAI_API_KEY", "test"); vi.stubEnv("OPENAI_BASE_URL", ""); await savePrefs(db, 1, { reader: true });
    await addPaper(db, 1, { name: "x.jpg", type: "image/jpeg", bytes: jpeg() });
    const f = go({}, 401); await readWaiting(db, 1, f); await readWaiting(db, 1, f);
    expect(f).toHaveBeenCalledTimes(1);
    expect((await listPapers(db, 1))[0].trouble).toBe("key");
  });
  it("a paper a person has answered about meanwhile stays answered", async () => {
    vi.stubEnv("OPENAI_API_KEY", "test"); vi.stubEnv("OPENAI_BASE_URL", ""); await savePrefs(db, 1, { reader: true });
    const id = await add({ ref: "5103", kg: "18 640" }), p = await addPaper(db, 1, { name: "x.jpg", type: "image/jpeg", bytes: jpeg() });
    await readWaiting(db, 1, (async () => { await settlePaper(db, 1, p.id, id, {}); return Response.json(said); }) as unknown as typeof fetch);
    expect(await getPaper(db, 1, p.id)).toMatchObject({ settled: true, found: { by: "service" } });
  });
  it("stops at the limit of the day", async () => {
    vi.stubEnv("OPENAI_API_KEY", "test"); vi.stubEnv("OPENAI_BASE_URL", ""); await savePrefs(db, 1, { reader: true });
    await db.insert(reads).values(Array.from({ length: 199 }, () => ({ companyId: 1 })));
    const p = await addPaper(db, 1, { name: "x.jpg", type: "image/jpeg", bytes: jpeg() }), f = go(said);
    await readPaper(db, 1, p.id, f); expect(f).toHaveBeenCalledTimes(1);
    // The same paper once more is one more question, and the day is over.
    await readPaper(db, 1, p.id, f); expect(f).toHaveBeenCalledTimes(1); expect((await listPapers(db, 1))[0].trouble).toBe("limit");
  });
  it("counts online what a company has, and all companies together", async () => {
    vi.stubEnv("DATABASE_URL", "postgres://nowhere"); vi.stubEnv("LADO_READS_A_DAY", "25");
    const many = async (company: number, n: number) => { let ok = 0; for (let i = 0; i < n; i++) if (await mayRead(db, company, null)) ok++; return ok; };
    expect(await many(1, 23)).toBe(20); expect(await many(2, 10)).toBe(5);
    await db.update(reads).set({ createdAt: sql`now() - interval '2 days'` as unknown as string }); expect(await many(2, 1)).toBe(1);
  });
});

describe("scales", () => {
  const l = load({ date: "2027-01-05", fromCountry: "EE", toCountry: "EE", gross: 33480, tare: 15020, kg: 18640, wasteCode: "150102" });
  it("full less empty is asked about when it is another weight", () => {
    const q = questionsFor(l).find((x) => x.field === "kg")!;
    expect([byScales(l), q.why, suggest(q, l, [])?.value]).toEqual([18460, "scales", 18460]);
    expect(questionsFor({ ...l, kg: 18450 }).some((x) => x.field === "kg")).toBe(false);
    expect(questionsFor(l, ["kg"]).some((x) => x.field === "kg")).toBe(false);
  });
  it("fill in the weight by themselves", async () => {
    const id = await add({ date: "05.01.2027", gross: "33 480" }); await saveLoad(db, 1, id, { tare: "15 020" });
    expect((await one(id)).kg).toBe(18460);
  });
  it("are read from the table of a weighbridge", async () => {
    const id = await startImport(db, 1, "scale.csv", { headers: ["Date", "Truck", "Gross weight kg", "Tare weight kg", "Net weight kg", "Ticket no"], rows: [["05.01.2027", "087 RSN", "33480", "15020", "18460", "W-0117"]] });
    await finishImport(db, 1, id, (await getImport(db, 1, id))!.matches.map((m) => m.field));
    expect((await listLoads(db, 1))[0]).toMatchObject({ gross: 33480, tare: 15020, kg: 18460, ticket: "W-0117" });
  });
});

describe("own rules", () => {
  const r = (id: number, field: string, value: string, thenField: string, thenValue: string) => ({ id, field, value, thenField, thenValue }) as Parameters<typeof apply>[0][number];
  it("fill empty places only, one after another, and end", () => {
    const rules = [r(1, "material", "Film", "wasteCode", "150102"), r(2, "wasteCode", "150102", "receiver", "Plastikas"), r(3, "receiver", "Plastikas", "material", "Other")];
    expect(apply(rules, load({ material: "film" })).map((x) => x.field)).toEqual(["wasteCode", "receiver"]);
    expect(apply(rules, load({ material: "film", wasteCode: "191204" }))).toEqual([]);
    expect(apply(rules, load({ material: "film" }), ["wasteCode"])).toEqual([]);
  });
  it("are offered where an answer follows from another field", () => {
    expect(offer("wasteCode", load({ material: "Film" }))).toEqual({ field: "material", value: "Film" });
    expect(offer("kg", load({ material: "Film" }))).toBeNull();
  });
  it("answer at once for old loads and by themselves for new ones", async () => {
    const a = await add({ material: "LDPE film" });
    expect(await saveRule(db, 1, { field: "material", value: "LDPE film", thenField: "wasteCode", thenValue: "xx" })).toEqual({ bad: ["wasteCode"] });
    expect(await saveRule(db, 1, { field: "material", value: "LDPE film", thenField: "wasteCode", thenValue: "15 01 02" })).toEqual({ filled: 1 });
    const b = await add({ material: "ldpe film" }), other = await add({ material: "LDPE film" }, 2);
    expect([(await one(a)).wasteCode, (await one(b)).wasteCode, (await one(other, 2)).wasteCode]).toEqual(["150102", "150102", null]);
    expect((await db.select().from(changes).where(eq(changes.by, "rule")))).toHaveLength(2);
    // A person's correction stays, and so does an emptied place.
    await saveLoad(db, 1, b, { wasteCode: "191204" }); expect((await one(b)).wasteCode).toBe("191204");
    await saveLoad(db, 1, b, { wasteCode: "" }); expect((await one(b)).wasteCode).toBeNull();
    const [rule] = await listRules(db, 1); expect(rule.used).toBe(2);
    await removeRule(db, 2, rule.id); expect(await listRules(db, 1)).toHaveLength(1);
    await removeRule(db, 1, rule.id); expect((await one(a)).wasteCode).toBe("150102");
  });
});

describe("papers to print", () => {
  const l = { id: 2, extra: {}, ...load({ fromCountry: "EE", toCountry: "LT", wasteCode: "150102", receiver: "Plastikas", kg: 18460, sender: "Kile", fromPlace: "Maardu" }) };
  it("start with the answers of the last load of the same kind", () => {
    const before = [{ ...l, id: 1, extra: { arranger: "We", basel: "EU3011", recovery: "R3", packages: "24" } }];
    expect(extraFor(l, before, "Näidis OÜ")).toEqual({ arranger: "We", basel: "EU3011", recovery: "R3" });
    expect(extraFor(l, [], "Näidis OÜ")).toEqual({ arranger: "Näidis OÜ" });
  });
  it("only across a border, and with a warning when Annex VII is not enough", () => {
    expect([crossesBorder(l), crossesBorder({ ...l, toCountry: "EE" }), crossesBorder({ ...l, toCountry: null })]).toEqual([true, false, false]);
    expect([annexWarning(l), annexWarning({ ...l, toCountry: "UA" }), annexWarning({ ...l, wasteCode: "150110*" })]).toEqual([null, "plastic", "hazardous"]);
  });
  it("the same weight in tonnes and kilograms, and sides from the cards", async () => {
    expect([tonnes(18460), tonnes(24000), tonnes(null)]).toEqual(["18,46", "24", ""]);
    expect(sidesOf(l, { arranger: "We" }, new Map())).toMatchObject({ arranger: { name: "We" }, sender: { name: "Kile", place: "Maardu" }, carrier: { name: "" } });
    const id = await add({ material: "Film" });
    expect(await saveExtra(db, 1, id, { recovery: "r3", basel: " eu3011 ", other: "x" })).toEqual({ recovery: "R3", basel: "EU3011" });
  });
});

describe("totals", () => {
  it("add up by month and say how many loads have no weight", () => {
    const x = (date: string, kg: number | null) => ({ ...load({ date, kg }), registers: ["KOTKAS" as const] });
    const t = group([x("2027-01-05", 1000), x("2027-01-06", null), x("2027-02-01", 500)], "month");
    expect(t.all).toMatchObject({ loads: 3, kg: 1500, noWeight: 1 });
    expect(t.groups.map((g) => [g.key, g.kg])).toEqual(expect.arrayContaining([["2027-01", 1000], ["2027-02", 500]]));
  });
});
