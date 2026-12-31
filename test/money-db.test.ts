import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import type { BankRow } from "@/core/bank";
import { emptyInvoice, emptyLine, type InvoiceData, type Line } from "@/core/invoice";
import { takeFile } from "@/db/door";
import { listBin, putBack } from "@/db/bin";
import { accept, addHand, before, chartOf, closeMonth, creditSale, decide, entries, freeRow, insertSale, leftOf, listLog, listRows, moneyBook, openMonth, orderPayments, payable, payFor, removeInvoice, rowAccount, saveInvoice, saveOwn, saveTheirs, tag, takeInvoice, takeStatement, toInvoice, unorder, writeSale } from "@/db/money";
import { open, type Db } from "@/db/open";
import { getPaper, getPrefs, savePrefs } from "@/db/papers";
import { loads, parties } from "@/db/schema";
import { addLoad } from "@/db/work";
import { balance, balanced, programRows } from "@/core/books";

let db: Db;
const US = 1, THEM = 2, ME = "ann@example.com", IBAN = "EE471000001020145685";
const line = (l: Partial<Line>): Line => ({ ...emptyLine(), ...l });
const day = (n = 0) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
const bill = (i: Partial<InvoiceData> = {}): InvoiceData => ({ ...emptyInvoice(), party: "Lasipaks OÜ", code: "10000002", vatNo: "EE100000002", number: "A-1001", date: "2026-11-10", due: "2026-11-24", iban: IBAN, reference: null, lines: [line({ text: "OCC 26-0412", qty: 22480, price: 950000, net: 213560, rate: 24 })], net: 213560, vat: 51254, total: 264814, ...i });
const add = async (typed: Record<string, string>, money: Partial<typeof loads.$inferInsert> = {}, company = US) => { const r = await addLoad(db, company, typed); if ("bad" in r) throw new Error(r.bad.join()); if (Object.keys(money).length) await db.update(loads).set(money).where(eq(loads.id, r.id)); return r.id; };
const one = async (id: number) => (await moneyBook(db, US)).invoices.find((i) => i.id === id)!;
const row = (r: Partial<BankRow>): BankRow => ({ key: `k${Math.random()}`, date: "2026-11-20", amount: -264814, currency: "EUR", own: null, party: "Lasipaks OÜ", iban: IBAN, reference: null, text: "", e2e: null, ...r });
let load = 0;
// One database for all tests, emptied before each, because starting one takes a second.
beforeAll(async () => { db = await open("memory"); });
beforeEach(async () => {
  await db.execute(sql`truncate loads, bin, parties, invoices, bank_rows, hand_entries, money_log, papers, prefs, yards, deals restart identity cascade`);
  await saveOwn(db, US, {});
  await savePrefs(db, US, { parts: ["invoices", "books"] });
  load = await add({ ref: "26-0412", date: "2026-11-03", sender: "Lasipaks OÜ", receiver: "Paperi Oy", fromCountry: "EE", toCountry: "FI", material: "OCC", wasteCode: "150101", kg: "22,480" }, { buy: 950000, sell: 1200000 });
});

describe("invoices that come in", () => {
  it("find their load, wait for a yes and teach LADO the seller", async () => {
    const id = await takeInvoice(db, US, bill(), { source: "service" }), i = await one(id);
    expect(i.lines[0].loadId).toBe(load); expect(i.step).toBe("wait"); expect(i.findings).toEqual([]);
    expect(await decide(db, US, id, "yes", ME)).toBeNull(); expect((await one(id)).saidBy).toBe(ME);
    expect((await db.select().from(parties).where(eq(parties.companyId, US)))[0]).toMatchObject({ name: "Lasipaks OÜ", banks: [IBAN], code: "10000002" });
    const next = await one(await takeInvoice(db, US, bill({ number: "A-1002", iban: "EE382200221020145685" }), { source: "service" }));
    expect(next.open.map((f) => f.key)).toEqual(["bank", "loadTwice"]);
  });
  it("cannot get a yes while something is wrong, until a person accepts it", async () => {
    const id = await takeInvoice(db, US, bill({ lines: [line({ text: "26-0412", qty: 23320, price: 950000, net: 221540, rate: 24 })], net: 221540, vat: 53170, total: 274710 }), { source: "service" }), i = await one(id);
    expect(i.open.map((f) => f.key)).toEqual(["weight"]); expect(await decide(db, US, id, "yes", ME)).toBe("open");
    await accept(db, US, id, tag(i.open[0]), ME); expect(await decide(db, US, id, "yes", ME)).toBeNull();
    expect((await listLog(db, US)).map((l) => l.what)).toEqual(["yes", "accepted"]);
  });
  it("do not let a hole be accepted", async () => { const id = await takeInvoice(db, US, bill({ number: null }), { source: "service" }), i = await one(id); await accept(db, US, id, tag(i.open[0]), ME); expect((await one(id)).open.map((f) => f.key)).toEqual(["noNumber"]); });
  it("get a yes from the rule only when nothing at all is to be seen", async () => {
    await savePrefs(db, US, { auto: 300000 });
    // A seller and a bank account nobody has said yes to yet wait for a person.
    const first = await takeInvoice(db, US, bill({ number: "A-0", lines: [] }), { source: "service" }); expect((await one(first)).step).toBe("wait"); for (const f of (await one(first)).open) await accept(db, US, first, tag(f), ME); expect(await decide(db, US, first, "yes", ME)).toBeNull();
    expect((await one(await takeInvoice(db, US, bill(), { source: "service" })))).toMatchObject({ step: "yes", saidBy: "LADO" });
    expect((await one(await takeInvoice(db, US, bill({ number: "A-2", lines: [] }), { source: "service" }))).step).toBe("wait");
    expect((await one(await takeInvoice(db, US, bill({ number: "A-3" }), { source: "words" }))).step).toBe("wait");
  });
  it("lose the yes when somebody changes them", async () => { const id = await takeInvoice(db, US, bill(), { source: "service" }); await decide(db, US, id, "yes", ME); await saveInvoice(db, US, id, bill({ number: "A-1001b" }), ME); expect(await one(id)).toMatchObject({ step: "wait", number: "A-1001b" }); });
  it("get no yes from no: a refused one waits again first, with its questions", async () => {
    const id = await takeInvoice(db, US, bill({ number: null }), { source: "service" }); await decide(db, US, id, "no", ME); expect(await decide(db, US, id, "yes", ME)).toBe("open"); expect((await one(id)).step).toBe("no");
    expect(await decide(db, US, id, "wait", ME)).toBeNull(); expect(await decide(db, US, id, "yes", ME)).toBe("open");
  });
  it("stay as they are while they are in a payment file", async () => {
    await saveOwn(db, US, { iban: "EE38 2200 2210 2014 5685" }); const id = await takeInvoice(db, US, bill(), { source: "service" }); await decide(db, US, id, "yes", ME); await orderPayments(db, US, [id], day(1), ME);
    for (const step of ["wait", "no"] as const) expect(await decide(db, US, id, step, ME)).toBe("ordered");
    expect(await saveInvoice(db, US, id, bill({ iban: "EE471000001020145685" }), ME)).toBe("ordered"); expect(await decide(db, US, id, "yes", ME)).toBeNull(); expect(payable(await moneyBook(db, US))).toEqual([]);
    await unorder(db, US, id, ME); expect(await decide(db, US, id, "wait", ME)).toBeNull();
  });
  it("keep the account they had when the seller gets another one later", async () => {
    const rent = (n: string, account: string | null = null) => bill({ kind: "other", party: "Rent OÜ", code: null, number: n, lines: [line({ text: "Rent", net: 10000, rate: 24, account })], net: 10000, vat: 2400, total: 12400 });
    const a = await takeInvoice(db, US, rent("R-1"), { source: "service" }); await decide(db, US, a, "yes", ME); expect((await one(a)).lines[0].account).toBe("5010");
    const b = await takeInvoice(db, US, rent("R-2", "5100"), { source: "service" }); await decide(db, US, b, "yes", ME);
    expect((await entries(db, US, await moneyBook(db, US))).find((e) => e.key === `I${a}`)!.moves.map((m) => m.account)).toContain("5010");
  });
  it("never point at a load of another company, whichever way they come", async () => {
    const other = await add({ ref: "X-1" }, {}, THEM);
    expect((await one(await takeInvoice(db, US, bill({ number: "H-1", lines: [line({ net: 100, loadId: other })] }), { source: "hand" }))).lines[0].loadId).toBeNull();
    const s = (await insertSale(db, US, { party: "Paperi Oy", code: null, vatNo: null, address: null, country: "FI", kind: "goods", lines: [line({ net: 100, loadId: other })], date: "2026-11-30", due: null }, ME))!; expect((await one(s)).lines[0].loadId).toBeNull();
  });
  it("belong to one company only", async () => {
    const id = await takeInvoice(db, US, bill(), { source: "service" });
    expect((await moneyBook(db, THEM)).invoices).toEqual([]); expect(await decide(db, THEM, id, "yes", ME)).toBe("gone"); expect(await removeInvoice(db, THEM, id, ME)).toBe(false);
    const other = await add({ ref: "X-1" }, {}, THEM); await saveInvoice(db, US, id, bill({ lines: [line({ net: 1, loadId: other })] }), ME); expect((await one(id)).lines[0].loadId).toBeNull();
  });
  it("come as an e-invoice through the same door, once", async () => {
    const x = new TextEncoder().encode(`<?xml version="1.0" encoding="UTF-8"?><E_Invoice><Invoice><InvoiceParties><SellerParty><Name>Lasipaks OÜ</Name></SellerParty></InvoiceParties><InvoiceInformation><InvoiceNumber>E-1</InvoiceNumber><InvoiceDate>2026-11-10</InvoiceDate></InvoiceInformation><InvoiceSumGroup><InvoiceSum>2135.60</InvoiceSum><TotalVATSum>512.54</TotalVATSum><TotalSum>2648.14</TotalSum></InvoiceSumGroup><InvoiceItem><InvoiceItemGroup><ItemEntry><Description>OCC 26-0412</Description><ItemDetailInfo><ItemUnit>t</ItemUnit><ItemAmount>22.48</ItemAmount><ItemPrice>95</ItemPrice></ItemDetailInfo><ItemSum>2135.60</ItemSum><VAT><VATRate>24</VATRate></VAT></ItemEntry></InvoiceItemGroup></InvoiceItem></Invoice></E_Invoice>`);
    const [t] = await takeFile(db, US, "arve.xml", x); expect(t).toMatchObject({ what: "invoice", again: false });
    const i = await one((t as { id: number }).id); expect(i).toMatchObject({ number: "E-1", source: "file", findings: [] }); expect(i.lines[0].loadId).toBe(load); expect(await getPaper(db, US, i.paperId!)).toMatchObject({ kind: "invoice", settled: true, loadId: load });
    expect((await takeFile(db, US, "copy.xml", x))[0]).toMatchObject({ what: "invoice", id: i.id, again: true });
    expect((await takeFile(db, THEM, "arve.xml", x))[0]).toMatchObject({ what: "no", why: "offInvoices" }); expect((await takeFile(db, US, "x.xml", new TextEncoder().encode("<?xml version='1.0'?><a/>")))[0]).toMatchObject({ why: "xml" });
  });
});

describe("the bin of invoices", () => {
  it("gives an invoice back with its lines, its yes and its paper", async () => {
    const id = await takeInvoice(db, US, bill(), { source: "service" }), was = await one(id); expect(await removeInvoice(db, US, id, ME)).toBeGreaterThan(0); expect((await moneyBook(db, US)).invoices).toEqual([]);
    const [b] = await listBin(db, US, ["invoice"]); expect(b).toMatchObject({ what: "invoice", who: ME }); expect(await putBack(db, THEM, b.id, ["invoice"], ME)).toBeNull();
    expect(await putBack(db, US, b.id, ["invoice"], ME)).toEqual({ what: "invoice", id }); const now = await one(id); expect(now).toEqual(was); expect((await listLog(db, US)).map((l) => l.what)).toEqual(expect.arrayContaining(["removed", "restored"]));
  });
});

describe("invoices that go out", () => {
  it("are written from loads, numbered without a gap and never for one load twice", async () => {
    const two = await add({ ref: "26-0413", date: "2026-11-04", receiver: "Paperi OY", fromCountry: "EE", toCountry: "FI", kg: "20,000" }, { sell: 1200000 });
    await db.insert(parties).values({ companyId: US, key: "paperi oy", name: "Paperi Oy", vatNo: "FI10000001", days: 30 });
    const [g] = toInvoice(await moneyBook(db, US), null); expect(g).toMatchObject({ kg: 42480, net: 509760 }); expect(g.loads.map((l) => l.id)).toEqual([load, two]);
    const id = (await writeSale(db, US, [load, two], ME, (l) => l.ref!, "2026-11-30"))!, i = await one(id);
    expect(i).toMatchObject({ number: "20260001", total: 509760, vat: 0, due: "2026-12-30", step: "yes" }); expect(i.lines.map((l) => l.tax)).toEqual(["eu", "eu"]); expect(i.reference).toMatch(/^20260001\d$/);
    expect(toInvoice(await moneyBook(db, US), null)).toEqual([]); expect(await writeSale(db, US, [load], ME, () => "", "2026-11-30")).toBeNull();
    const credit = (await creditSale(db, US, id, ME, "2026-12-01"))!; expect(await one(credit)).toMatchObject({ number: "20260002", total: -509760, creditOf: id }); expect(await creditSale(db, US, id, ME)).toBe(credit); expect(toInvoice(await moneyBook(db, US), null)[0].loads).toHaveLength(2);
  });
  it("go on from the last number of the program before", async () => {
    await savePrefs(db, US, { lastNo: "AB-2026-0412" }); const id = (await writeSale(db, US, [load], ME, () => "", "2026-11-30"))!; expect((await one(id)).number).toBe("AB-2026-0413"); expect((await one((await creditSale(db, US, id, ME, "2026-12-01"))!)).number).toBe("AB-2026-0414");
  });
  it("get different numbers when two people write at once", async () => {
    const two = await add({ ref: "Z", date: "2026-11-04", receiver: "Teine OÜ", toCountry: "EE", fromCountry: "EE", kg: "1,000" }, { sell: 1000000 });
    const ids = await Promise.all([writeSale(db, US, [load], ME, () => "a", "2026-11-30"), writeSale(db, US, [two], ME, () => "b", "2026-11-30")]), numbers = await Promise.all(ids.map(async (i) => (await one(i!)).number));
    expect([...numbers].sort()).toEqual(["20260001", "20260002"]); expect((await one(ids[1]!)).lines[0]).toMatchObject({ tax: "home", rate: 24, net: 10000 });
  });
  it("is written once, also when two people press at the same moment", async () => {
    const ids = await Promise.all([1, 2, 3].map(() => writeSale(db, US, [load], ME, () => "", "2026-11-30"))); expect(ids.filter(Boolean)).toHaveLength(1);
    const id = ids.find(Boolean)!, back = await Promise.all([1, 2].map(() => creditSale(db, US, id, ME))); expect(new Set(back).size).toBe(1); expect((await moneyBook(db, US)).invoices).toHaveLength(2);
  });
  it("cannot be thrown away", async () => { const id = (await writeSale(db, US, [load], ME, () => "", "2026-11-30"))!; expect(await removeInvoice(db, US, id, ME)).toBe(false); });
});

describe("bank", () => {
  const paidUp = async () => { const id = await takeInvoice(db, US, bill(), { source: "service" }); await decide(db, US, id, "yes", ME); return id; };
  it("makes a file once for each invoice and only with our account", async () => {
    const id = await paidUp(); expect(await orderPayments(db, US, [id], day(1), ME)).toBe("iban");
    await saveOwn(db, US, { iban: "EE38 2200 2210 2014 5685" }); const got = await orderPayments(db, US, [id], day(1), ME); expect(got).toMatchObject({ ids: [id] }); expect((got as { file: string }).file).toContain("<InstdAmt Ccy=\"EUR\">2648.14</InstdAmt>");
    expect(payable(await moneyBook(db, US))).toEqual([]); expect(await orderPayments(db, US, [id], day(1), ME)).toBe("none"); expect(await orderPayments(db, US, [id], "2020-01-01", ME)).toBe("none");
  });
  it("takes a statement only from somebody who may see the bank", async () => {
    const camt = new TextEncoder().encode(`<?xml version="1.0"?><Document xmlns="urn:iso:std:iso:20022:tech:xsd:camt.053.001.02"><BkToCstmrStmt><Stmt><Acct><Id><IBAN>EE382200221020145685</IBAN></Id></Acct><Ntry><Amt Ccy="EUR">10.00</Amt><CdtDbtInd>CRDT</CdtDbtInd><Sts>BOOK</Sts><BookgDt><Dt>2026-11-15</Dt></BookgDt></Ntry></Stmt></BkToCstmrStmt></Document>`);
    expect(await takeFile(db, US, "s.xml", camt, { straight: true })).toMatchObject([{ what: "no", why: "noMoney" }]); expect(await listRows(db, US, await moneyBook(db, US))).toEqual([]);
    expect(await takeFile(db, US, "s.xml", camt, { money: true, who: ME })).toMatchObject([{ what: "bank", counts: { added: 1 } }]);
  });
  it("explains what a number explains and asks about the rest", async () => {
    const id = await paidUp(), rows = [row({ key: "a", text: "Arve A-1001" }), row({ key: "b", amount: -500, party: null, iban: null, text: "Teenustasu" })];
    expect(await takeStatement(db, US, rows, ME)).toEqual({ added: 2, known: 0, matched: 1, ask: 1 }); expect(await takeStatement(db, US, rows, ME)).toEqual({ added: 0, known: 2, matched: 0, ask: 0 });
    expect(leftOf(await one(id))).toBe(0); expect(await decide(db, US, id, "wait", ME)).toBe("paid"); expect(await saveInvoice(db, US, id, bill(), ME)).toBe("paid");
    const fee = (await listRows(db, US, await moneyBook(db, US))).find((r) => r.left > 0)!; expect(await rowAccount(db, US, fee.id, "nope")).toBe(false); expect(await rowAccount(db, US, fee.id, "5800")).toBe(true); expect(await rowAccount(db, THEM, fee.id, "5800")).toBe(false);
  });
  it("remembers where the same payment went twice", async () => {
    const fee = (key: string, text: string) => row({ key, amount: -500, party: null, iban: null, text });
    await takeStatement(db, US, [fee("a", "Teenustasu 10"), fee("b", "Teenustasu 11")], ME); for (const r of await listRows(db, US, await moneyBook(db, US))) await rowAccount(db, US, r.id, "5800");
    expect(await takeStatement(db, US, [fee("c", "Teenustasu 12")], ME)).toMatchObject({ matched: 1 });
  });
  it("lets a person say what a payment was for, and take it back", async () => {
    const id = await paidUp(); await takeStatement(db, US, [row({ key: "a", amount: -100000, text: "ettemaks" })], ME);
    const r = (await listRows(db, US, await moneyBook(db, US)))[0]; expect(r.maybe).toEqual([id]); expect(await payFor(db, THEM, r.id, id, ME)).toBe(false); expect(await payFor(db, US, r.id, id, ME)).toBe(true); expect(leftOf(await one(id))).toBe(164814);
    expect(await freeRow(db, US, r.id, ME)).toBe(true); expect(leftOf(await one(id))).toBe(264814);
  });
});

describe("books of a month", () => {
  it("speak the account numbers of another program", async () => {
    const id = await takeInvoice(db, US, bill(), { source: "service" }); await decide(db, US, id, "yes", ME);
    expect(await saveTheirs(db, US, { "2010": " 60.01 ", "4010": "41-1", "9999": "1" })).toEqual([]); expect((await getPrefs(db, US)).theirs).toEqual({ "2010": "60.01", "4010": "41-1" });
    expect(await saveTheirs(db, US, { "2010": "=1+1", "4010": "10" })).toEqual(["2010"]); expect((await getPrefs(db, US)).theirs["4010"]).toBe("41-1");
    const rows = async () => programRows(await entries(db, US, await moneyBook(db, US)), await chartOf(db, US), (await getPrefs(db, US)).theirs, "en");
    expect((await rows()).map((r) => r.account).sort()).toEqual(["1510", "41-1", "60.01"]); expect((await rows()).reduce((n, r) => n + r.debit - r.credit, 0)).toBe(0);
    await saveTheirs(db, US, { "2010": "" }); expect((await rows()).map((r) => r.account)).toContain("2010"); expect((await getPrefs(db, THEM)).theirs).toEqual({});
  });
  it("balance, close when nothing is left open, and stay closed", async () => {
    const id = await takeInvoice(db, US, bill(), { source: "service" }); await takeStatement(db, US, [row({ key: "a", text: "A-1001" })], ME);
    const look = async (m = "2026-11") => { const b = await moneyBook(db, US); return before(b, await listRows(db, US, b), m, (await entries(db, US, b))[0]?.date.slice(0, 7) ?? null).filter((x) => x.n).map((x) => x.key); };
    expect(await look()).toEqual(["invoices", "rows", "loads"]); expect(await closeMonth(db, US, "2026-11", ME)).toBe(false);
    await decide(db, US, id, "yes", ME); const r = (await listRows(db, US, await moneyBook(db, US)))[0]; await payFor(db, US, r.id, id, ME);
    expect(await addHand(db, US, { date: "2026-11-30", text: "Wages", moves: [{ account: "5100", debit: 100, credit: 0 }, { account: "2400", debit: 0, credit: 99 }] }, ME)).toBe("balance");
    expect(await addHand(db, US, { date: "2026-11-30", text: "Wages", moves: [{ account: "5100", debit: 100, credit: 0 }, { account: "2400", debit: 0, credit: 100 }] }, ME)).toBeNull();
    const all = await entries(db, US, await moneyBook(db, US)); expect(all).toHaveLength(3); expect(all.every((e) => balanced(e.moves))).toBe(true); expect(balance(all, "2026-11", "2026-11").reduce((n, b) => n + b.after, 0)).toBe(0);
    expect(await closeMonth(db, US, "2026-11", ME)).toBe(true);
    expect(await decide(db, US, id, "no", ME)).toBe("closed"); expect(await saveInvoice(db, US, id, bill(), ME)).toBe("closed"); expect(await freeRow(db, US, r.id, ME)).toBe(false); expect(await addHand(db, US, { date: "2026-11-01", text: "x", moves: [{ account: "5100", debit: 1, credit: 0 }, { account: "1010", debit: 0, credit: 1 }] }, ME)).toBe("closed");
    expect((await one(await takeInvoice(db, US, bill({ number: "late" }), { source: "service" }))).open.map((f) => f.key)).toContain("closed"); expect(await takeStatement(db, US, [row({ key: "z" })], ME)).toMatchObject({ added: 0 });
    await openMonth(db, US, ME); expect((await moneyBook(db, US)).prefs.closedTo).toBeNull(); expect((await listLog(db, US))[0]).toMatchObject({ what: "opened", about: "2026-11" });
  });
});
