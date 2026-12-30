import { describe, expect, it } from "vitest";
import { endToEnd, fit, latin, openXml, paymentFile, readStatement, tableToRows, BANK, type BankRow, type OpenInvoice } from "@/core/bank";
import { balance, balanced, CHART, entryOfInvoice, entryOfRow, profit } from "@/core/books";
import { guessInvoice, lacksForE, readEInvoice, writeUbl, type Own } from "@/core/einvoice";
import { cleanIban, makeReference, referenceOk, sayIban } from "@/core/iban";
import { difference, emptyInvoice, emptyLine, loadOf, lookOver, sumUp, type InvoiceData, type Known, type Line, type LoadForMoney } from "@/core/invoice";
import { cleanAmount, cleanMoney, cleanPrice, fileMoney, filePrice, sayMoney, sayPrice, taxOf, times } from "@/core/money";
import { question, SCHEMA, understand, understandInvoice } from "@/core/reader";
import { boxes, buyerReckons, monthOf, named, parts, ratesOn, settleTax, taxOfSale, taxWords, usualRate, vatRows, type Booked } from "@/core/vat";

const line = (l: Partial<Line>): Line => ({ ...emptyLine(), ...l });
const inv = (i: Partial<InvoiceData>): InvoiceData => ({ ...emptyInvoice(), ...i });
const load = (l: Partial<LoadForMoney>): LoadForMoney => ({ id: 1, ref: null, date: null, sender: null, receiver: null, carrier: null, truck: null, trailer: null, ticket: null, material: null, fromPlace: null, toPlace: null, kg: null, there: null, agreed: { buy: null, sell: null, haul: null }, ...l });

describe("money", () => {
  it.each([["1 234,56", 123456], ["1.234,56", 123456], ["1,234.56", 123456], ["€ 95", 9500], ["-12.5", -1250], ["95,00-", -9500], ["(3,10)", -310], ["1 000 000,00 €", 100000000], ["12,345", 1235], ["", null], ["abc", null], ["1.2.3,4,5", null], [1.005, 101]])("reads %s", (v, c) => expect(cleanMoney(v)).toBe(c));
  it("keeps amounts and prices exact", () => {
    expect(cleanAmount("22,480")).toBe(22480); expect(cleanPrice("95")).toBe(950000); expect(times(22480, 950000)).toBe(213560); expect(taxOf(213560, 24)).toBe(51254); expect(taxOf(-213560, 24)).toBe(-51254);
  });
  it("writes for files and for people", () => {
    expect(fileMoney(-5)).toBe("-0.05"); expect(filePrice(950000)).toBe("95.00"); expect(filePrice(951234)).toBe("95.1234");
    expect(sayMoney(123456789, "ru")).toBe("1\u00a0234\u00a0567,89\u00a0€"); expect(sayMoney(-100, "en")).toBe("\u22121.00\u00a0€"); expect(sayPrice(950000, "ru")).toBe("95,00");
  });
});

describe("accounts and references", () => {
  it("knows a real account by its check digits", () => { expect(cleanIban("EE38 2200 2210 2014 5685")).toBe("EE382200221020145685"); expect(cleanIban("EE39 2200 2210 2014 5685")).toBeNull(); expect(sayIban("EE382200221020145685")).toBe("EE38 2200 2210 2014 5685"); });
  it("makes and checks an Estonian reference", () => { expect(makeReference("12131295")).toBe("121312952"); expect(referenceOk("121312952")).toBe(true); expect(referenceOk("121312953")).toBe(false); expect(referenceOk("RF31121312952")).toBe(true); });
});

describe("a line finds its load", () => {
  const all = [load({ id: 1, ref: "26-0412", date: "2026-11-03", truck: "123 ABC", kg: 22480 }), load({ id: 2, ref: "26-0413", date: "2026-11-04", truck: "123 ABC", kg: 21900 }), load({ id: 3, ref: "26-0420", date: "2026-11-05", truck: "777 XYZ", ticket: "W-9981", kg: 20000 }), load({ id: 4, ref: "26-0420", date: "2026-11-06", truck: "555 KLM", kg: 20500 })];
  it("by its number", () => expect(loadOf({ text: "OCC 1.05, order 26-0413", qty: 21900, unit: "t" }, all)?.id).toBe(2));
  it("by the weighing ticket", () => expect(loadOf({ text: "ticket W-9981", qty: null, unit: "t" }, all)?.id).toBe(3));
  it("by truck and day", () => expect(loadOf({ text: "Transport 123ABC 03.11.2026", qty: 1000, unit: "pcs" }, all)?.id).toBe(1));
  it("by the weight when one number stands for two trucks", () => expect(loadOf({ text: "26-0420", qty: 20500, unit: "t" }, all)?.id).toBe(4));
  it("asks when it is not certain", () => { expect(loadOf({ text: "26-0420", qty: 20100, unit: "t" }, all)).toBeNull(); expect(loadOf({ text: "123 ABC", qty: null, unit: "t" }, all)).toBeNull(); expect(loadOf({ text: "Invoice 26", qty: null, unit: "t" }, all)).toBeNull(); });
});

describe("what a careful bookkeeper would see", () => {
  const known = (k: Partial<Known> = {}): Known => ({ loads: [load({ id: 1, ref: "26-0412", sender: "Lasipaks OÜ", carrier: "Vedu OÜ", kg: 22480, there: 22400, agreed: { buy: 950000, sell: 1200000, haul: 6200000 } })], parties: new Map([["lasipaks", { banks: ["EE382200221020145685"] }]]), others: [], country: "EE", payBy: "sent", closedTo: null, slacks: { usual: { kg: 50, pct: 0 }, own: new Map() }, ...k });
  const good = () => inv({ party: "Lasipaks OÜ", number: "A-1", date: "2026-11-10", iban: "EE382200221020145685", lines: [line({ qty: 22480, price: 950000, net: 213560, rate: 24, loadId: 1 })], net: 213560, vat: 51254, total: 264814 });
  const keys = (i: InvoiceData, k?: Partial<Known>) => lookOver(i, known({ parties: new Map([[...known().parties][0], ["lasipaks ou", { banks: ["EE382200221020145685"] }]]), ...k })).map((f) => f.key);
  it("has nothing to say about a right invoice", () => expect(keys(good())).toEqual([]));
  it("sees more weight and what it costs", () => { const i = good(); i.lines[0] = line({ qty: 23320, price: 950000, net: 221540, rate: 24, loadId: 1 }); Object.assign(i, { net: 221540, vat: 53170, total: 274710 }); const f = lookOver(i, known()); expect(f.find((x) => x.key === "weight")).toMatchObject({ level: "stop", is: 23320, was: 22480, more: 7980 }); expect(difference(f)).toBe(7980); });
  it("lets a few kilograms pass", () => { const i = good(); i.lines[0].qty = 22500; i.lines[0].net = 213750; Object.assign(i, { net: 213750, vat: 51300, total: 265050 }); expect(keys(i)).toEqual([]); });
  it("sees another price, also in kilograms", () => { const i = good(); i.lines[0] = line({ qty: 22480_000, unit: "kg", price: 970, net: 218056, rate: 24, loadId: 1 }); Object.assign(i, { net: 218056, vat: 52333, total: 270389 }); expect(lookOver(i, known()).find((x) => x.key === "price")).toMatchObject({ is: 970000, was: 950000, more: 4496 }); });
  it("sees another account, the same invoice twice and a load paid twice", () => {
    expect(keys({ ...good(), iban: "EE471000001020145685" })).toContain("bank");
    const other = { id: 9, way: "in" as const, number: "a 1", party: "LASIPAKS OÜ", total: 1, date: null, kind: "goods" as const, step: "yes" as const, loadIds: [1] };
    expect(keys(good(), { others: [other] })).toEqual(["twice", "loadTwice"]);
    expect(keys(good(), { others: [{ ...other, step: "no" }] })).toEqual([]);
  });
  it("sees wrong sums, wrong VAT, a closed month", () => { expect(keys({ ...good(), total: 264800 })).toContain("sums"); expect(keys({ ...good(), vat: 51000, total: 264560 })).toContain("vat"); expect(keys(good(), { closedTo: "2026-11" })).toContain("closed"); });
  it("holds transport against the agreed price", () => { const i = inv({ kind: "transport", party: "Vedu OÜ", number: "7", date: "2026-11-10", lines: [line({ qty: 1000, unit: "pcs", net: 70000, rate: 24, loadId: 1 })], net: 70000, vat: 16800, total: 86800 }); expect(lookOver(i, known()).find((f) => f.key === "haul")).toMatchObject({ is: 70000, was: 62000, more: 8000 }); });
  it("asks for a load when a line has none", () => { const i = good(); i.lines[0].loadId = null; expect(keys(i)).toEqual(["noLoad"]); });
});

describe("VAT", () => {
  it("knows the rates by day", () => { expect(ratesOn("EE", "2026-11-01")).toEqual([24, 13, 9]); expect(usualRate("EE", "2025-06-30")).toBe(22); expect(usualRate("LV", "2027-01-01")).toBe(21); });
  it("knows which waste the buyer reckons", () => { expect(buyerReckons("EE", "170405")).toBe(true); expect(buyerReckons("EE", "19 12 01")).toBe(false); expect(buyerReckons("EE", "150101")).toBe(false); expect(buyerReckons("LV", "200136")).toBe(true); expect(buyerReckons("LV", "200135*")).toBe(true); expect(buyerReckons("EE", "200136")).toBe(false); expect(buyerReckons("LV", "191204")).toBe(false); });
  it("finds the way of a sale", () => {
    const s = { us: "EE", buyerVat: "EE100000001", from: "EE", to: "EE", wasteCode: "150101", goods: true };
    expect(taxOfSale(s)).toBe("home"); expect(taxOfSale({ ...s, wasteCode: "170405" })).toBe("reverse"); expect(taxOfSale({ ...s, wasteCode: "170405", buyerVat: null })).toBe("home");
    expect(taxOfSale({ ...s, buyerVat: "FI10000001", to: "FI" })).toBe("eu"); expect(taxOfSale({ ...s, buyerVat: null, to: "FI" })).toBe("home"); expect(taxOfSale({ ...s, buyerVat: null, to: "TR" })).toBe("export"); expect(taxOfSale({ ...s, buyerVat: "LV40000000001", from: "LV", to: "LV" })).toBe("home");
    expect(taxWords("eu", "EE", true)).toContain("Article 138"); expect(taxWords("home", "EE", true)).toBeNull();
  });
  const b = (id: number, i: Partial<InvoiceData>): Booked => ({ ...inv({ date: "2027-01-15", party: `P${id}`, code: `1000000${id}`, number: String(id), ...i, ...sumUp(i.lines ?? []) }), id });
  const month = [b(1, { way: "out", lines: [line({ net: 100000, rate: 24 })] }), b(2, { way: "out", vatNo: "FI10000001", lines: [line({ net: 200000, tax: "eu" })] }), b(3, { way: "out", lines: [line({ net: 50000, tax: "reverse" })] }), b(4, { way: "in", lines: [line({ net: 150000, rate: 24 })] }), b(5, { way: "in", kind: "transport", vatNo: "LV40000000001", lines: [line({ net: 30000, tax: "eu" })] }), b(6, { way: "in", lines: [line({ net: 10000, tax: "reverse" })] })];
  it("fills the boxes of the old return", () => {
    const x = boxes(month);
    expect(x["1"]).toBe(100000 + 30000 + 10000); expect(x["3"]).toBe(200000); expect(x["3.1"]).toBe(200000); expect(x["3.1.1"]).toBe(200000); expect(x["9"]).toBe(50000);
    expect(x["4"]).toBe(33600); expect(x["5"]).toBe(36000 + 7200 + 2400); expect(x["6"]).toBe(30000); expect(x["6.1"]).toBe(0); expect(x["7.1"]).toBe(10000); expect(x["12"]).toBe(0); expect(x["13"]).toBe(12000);
  });
  it("makes the rows of the new return", () => {
    const rows = vatRows(month).map((r) => `${r.code} ${r.amount}`);
    expect(rows).toEqual(["M_101 100000", "M_201 200000", "M_105 50000", "O_101 36000", "S_102 30000", "O_402 7200", "S_105 10000", "O_405 2400"]);
    expect(vatRows(month)[1]).toMatchObject({ partyCode: "FI10000001", country: "FI" });
  });
  it("names partners from 1000 € a month", () => { expect(named(month, "out").map((p) => p.net)).toEqual([100000]); expect(named(month, "in").map((p) => p.net)).toEqual([150000]); expect(monthOf(month[0])).toBe("2027-01"); });
  it("believes the VAT on the paper when it is only rounding", () => expect(parts(inv({ vat: 2401, lines: [line({ net: 10000, rate: 24 })] }))[0].vat).toBe(2401));
  it("turns a purchase from another country into one with our own VAT", () => { const i = inv({ vatNo: "LV40000000001", lines: [line({ net: 100, tax: "free" })] }); expect(settleTax(i, "EE").lines[0].tax).toBe("eu"); expect(settleTax(i, "LV").lines[0].tax).toBe("free"); });
});

describe("bank", () => {
  const xml = (rows: string) => `<?xml version="1.0"?><Document xmlns="urn:iso:std:iso:20022:tech:xsd:camt.053.001.02"><BkToCstmrStmt><Stmt><Acct><Id><IBAN>EE382200221020145685</IBAN></Id></Acct>${rows}</Stmt></BkToCstmrStmt></Document>`;
  const ntry = (amount: string, ind: string, inner: string) => `<Ntry><Amt Ccy="EUR">${amount}</Amt><CdtDbtInd>${ind}</CdtDbtInd><Sts>BOOK</Sts><BookgDt><Dt>2027-01-15</Dt></BookgDt>${inner}</Ntry>`;
  it("reads a statement", () => {
    const got = readStatement(openXml(xml(ntry("124.00", "DBIT", `<NtryDtls><TxDtls><Refs><AcctSvcrRef>X1</AcctSvcrRef><EndToEndId>LADO-7</EndToEndId></Refs><RltdPties><Cdtr><Nm>Seller O&#220;</Nm></Cdtr><CdtrAcct><Id><IBAN>EE471000001020145685</IBAN></Id></CdtrAcct></RltdPties><RmtInf><Ustrd>Invoice 10452</Ustrd></RmtInf></TxDtls></NtryDtls>`) + ntry("300.00", "CRDT", `<NtryDtls><TxDtls><RltdPties><Dbtr><Pty><Nm>Buyer &amp; Co</Nm></Pty></Dbtr></RltdPties><RmtInf><Strd><CdtrRefInf><Ref>121312952</Ref></CdtrRefInf></Strd></RmtInf></TxDtls></NtryDtls>`)))!)!;
    expect(got).toHaveLength(2);
    expect(got[0]).toMatchObject({ date: "2027-01-15", amount: -12400, party: "Seller OÜ", e2e: "LADO-7", text: "Invoice 10452", own: "EE382200221020145685" });
    expect(got[1]).toMatchObject({ amount: 30000, party: "Buyer & Co", reference: "121312952" });
  });
  it("keeps two equal rows apart and refuses tricks", () => {
    const two = readStatement(openXml(xml(ntry("5.00", "DBIT", "<AddtlNtryInf>Fee</AddtlNtryInf>").repeat(2)))!)!;
    expect(new Set(two.map((r) => r.key)).size).toBe(2);
    expect(openXml(`<!DOCTYPE x [<!ENTITY a "b">]><x>&a;</x>`)).toBeNull(); expect(openXml("<x><y></x>")).toBeNull(); expect(readStatement(openXml("<Other/>")!)).toBeNull();
  });
  it("reads a statement saved as a table", () => {
    const t = BANK.findTable([["Kliendi konto", "Kuupäev", "Saaja/Maksja", "Selgitus", "Summa", "Valuuta", "Deebet/Kreedit", "Arhiveerimistunnus", "Viitenumber"], ["EE382200221020145685", "15.01.2027", "Lasipaks OÜ", "Arve A-1", "2648,14", "EUR", "D", "2027011500001", ""], ["EE382200221020145685", "16.01.2027", "Ostja OY", "", "100,00", "EUR", "K", "2027011600001", "121312952"], ["EE382200221020145685", "16.01.2027", "", "lõppsaldo", "5,00", "EUR", "K", "", ""]])!;
    expect(tableToRows(t)).toMatchObject([{ amount: -264814, party: "Lasipaks OÜ" }, { amount: 10000, reference: "121312952" }]);
    expect(tableToRows({ headers: ["Date", "Sender", "Weight"], rows: [["15.01.2027", "A", "22"]] })).toBeNull();
  });
  const row = (r: Partial<BankRow>): BankRow => ({ key: "k", date: "2027-01-15", amount: -264814, currency: "EUR", own: null, party: null, iban: null, reference: null, text: "", e2e: null, ...r });
  const open: OpenInvoice[] = [{ id: 7, way: "in", number: "A-1001", party: "Lasipaks OÜ", iban: "EE471000001020145685", reference: "121312952", left: 264814 }, { id: 8, way: "in", number: "A-1002", party: "Lasipaks OÜ", iban: "EE471000001020145685", reference: null, left: 10000 }, { id: 9, way: "out", number: "20270001", party: "Ostja OY", iban: null, reference: "202700017", left: 50000 }];
  it("is sure when a number says so", () => {
    expect(fit(row({ e2e: endToEnd(7) }), open)).toEqual({ sure: [{ id: 7, amount: 264814 }] });
    expect(fit(row({ amount: 50000, reference: "202700017" }), open)).toEqual({ sure: [{ id: 9, amount: 50000 }] });
    expect(fit(row({ amount: -274814, party: "LASIPAKS OÜ", text: "Arved A-1001, A-1002" }), open)).toEqual({ sure: [{ id: 7, amount: 264814 }, { id: 8, amount: 10000 }] });
    expect(fit(row({ amount: 20000, party: "Ostja OY", text: "part of 20270001" }), open)).toEqual({ sure: [{ id: 9, amount: 20000 }] });
  });
  it("asks when only the sum or the name fits, or there is too much money", () => {
    expect(fit(row({ amount: -10000 }), open)).toEqual({ maybe: [8] }); expect(fit(row({ amount: -999, party: "Lasipaks OÜ" }), open)).toEqual({ maybe: [7, 8] });
    expect(fit(row({ amount: 60000, reference: "202700017" }), open)).toEqual({ maybe: [9] }); expect(fit(row({ amount: 10000 }), open)).toEqual({ maybe: [] });
  });
  it("writes a payment file", () => {
    const f = paymentFile({ name: "Näidis OÜ", iban: "EE382200221020145685" }, [{ id: 7, to: "Lasipaks OÜ <x>", iban: "EE471000001020145685", amount: 264814, reference: "121312952", text: "Invoice A-1" }, { id: 8, to: "B", iban: "EE471000001020145685", amount: 1, reference: null, text: "Invoice «8» & more" }], "2027-01-20", "2027-01-15T10:00:00"), doc = openXml(f)!;
    expect(f).toContain("pain.001.001.09"); expect(f).toContain("<CtrlSum>2648.15</CtrlSum>"); expect(f).toContain("<Nm>Lasipaks OU x</Nm>"); expect(f).toContain("<Ref>121312952</Ref>"); expect(f).toContain("<Ustrd>Invoice 8 more</Ustrd>"); expect(f).toContain("<EndToEndId>LADO-8</EndToEndId>"); expect(doc).not.toBeNull();
    expect(latin("Šķūnis žurnāls Õ", 70)).toBe("Skunis zurnals O");
  });
});

describe("e-invoices", () => {
  const us: Own = { name: "Näidis & Ko OÜ", country: "EE", code: "10000001", vatNo: "EE100000001", address: "Tee 1", town: "Tallinn", zip: "10111", iban: "EE382200221020145685", bank: null, email: "a@example.com", phone: null };
  const buyer = { name: "Paperi Oy", country: "FI", code: "10000001", vatNo: "FI10000001", address: "Katu 2" };
  const sale = inv({ way: "out", number: "20270001", date: "2027-01-15", due: "2027-01-29", reference: "202700017", lines: [line({ text: "OCC 1.05 <26-0412>", qty: 22480, price: 1200000, net: 269760, tax: "eu", rate: 0 })], net: 269760, vat: 0, total: 269760 });
  it("reads back what it wrote", () => {
    const x = writeUbl(sale, us, buyer, { date: "2027-01-10", country: "FI" }), [got] = readEInvoice(openXml(x)!)!;
    expect(got).toMatchObject({ number: "20270001", date: "2027-01-15", due: "2027-01-29", party: "Näidis & Ko OÜ", code: "10000001", vatNo: "EE100000001", iban: "EE382200221020145685", reference: "202700017", net: 269760, vat: 0, total: 269760 });
    expect(got.lines[0]).toMatchObject({ qty: 22480, unit: "t", price: 1200000, net: 269760, tax: "eu", rate: 0 }); expect(got.lines[0].text).toContain("<26-0412>");
  });
  it("writes a credit note with plus numbers and reads it as minus", () => {
    const c = { ...sale, number: "20270002", lines: [line({ text: "x", qty: -22480, price: 1200000, net: -269760, rate: 24 })], ...sumUp([line({ net: -269760, rate: 24 })]) }, x = writeUbl(c, us, buyer);
    expect(x).toContain("<CreditNote "); expect(x).not.toContain(">-"); expect(readEInvoice(openXml(x)!)![0]).toMatchObject({ net: -269760, vat: -64742, total: -334502, lines: [{ qty: -22480, net: -269760, rate: 24 }] });
  });
  it("says what is missing", () => { expect(lacksForE(sale, us, buyer)).toEqual([]); expect(lacksForE(sale, { ...us, iban: null, code: null }, { ...buyer, code: null, vatNo: null })).toEqual(["ourCode", "buyerCode", "buyerVat", "iban"]); });
  it("reads an Estonian e-arve with several invoices", () => {
    const one = (n: string, type: string) => `<Invoice invoiceId="${n}"><InvoiceParties><SellerParty><Name>Lasipaks OÜ</Name><RegNumber>10000002</RegNumber><VATRegNumber>EE100000002</VATRegNumber><AccountInfo><AccountNumber>1</AccountNumber><IBAN>EE471000001020145685</IBAN></AccountInfo></SellerParty><BuyerParty><Name>Näidis OÜ</Name></BuyerParty></InvoiceParties><InvoiceInformation><Type type="${type}"/><DocumentName>Arve</DocumentName><InvoiceNumber>${n}</InvoiceNumber><InvoiceDate>2027-01-15</InvoiceDate><DueDate>2027-01-29</DueDate><PaymentReferenceNumber>121312952</PaymentReferenceNumber></InvoiceInformation><InvoiceSumGroup><InvoiceSum>2135.60</InvoiceSum><TotalVATSum>512.54</TotalVATSum><TotalSum>2648.14</TotalSum><Currency>EUR</Currency></InvoiceSumGroup><InvoiceItem><InvoiceItemGroup><ItemEntry><Description>OCC 26-0412</Description><ItemDetailInfo><ItemUnit>t</ItemUnit><ItemAmount>22.480</ItemAmount><ItemPrice>95.00</ItemPrice></ItemDetailInfo><ItemSum>2135.60</ItemSum><VAT><VATRate>24</VATRate><VATSum>512.54</VATSum></VAT></ItemEntry></InvoiceItemGroup></InvoiceItem></Invoice>`;
    const got = readEInvoice(openXml(`<?xml version="1.0"?><E_Invoice>${one("A-1", "DEB")}${one("A-2", "CRE")}</E_Invoice>`)!)!;
    expect(got).toHaveLength(2); expect(got[0]).toMatchObject({ number: "A-1", party: "Lasipaks OÜ", code: "10000002", iban: "EE471000001020145685", net: 213560, vat: 51254, total: 264814, lines: [{ qty: 22480, unit: "t", price: 950000, net: 213560, rate: 24 }] }); expect(got[1]).toMatchObject({ total: -264814, lines: [{ net: -213560 }] });
    expect(readEInvoice(openXml("<Order/>")!)).toBeNull();
  });
  it("guesses from the words of a PDF", () => {
    expect(guessInvoice("Lasipaks OÜ\nARVE nr 2027-118\nKuupäev: 15.01.2027\nMaksetähtaeg: 29.01.2027\nReg nr 10000002\nKMKR EE100000002\nSumma 2135,60\nKäibemaks 24% 512,54\nKokku tasuda: 2 648,14 EUR\nEE47 1000 0010 2014 5685\nViitenumber 121312952")).toMatchObject({ number: "2027-118", date: "2027-01-15", due: "2027-01-29", code: "10000002", vatNo: "EE100000002", total: 264814, iban: "EE471000001020145685", reference: "121312952" });
    expect(guessInvoice("nothing here").total).toBeNull();
  });
});

describe("the reading service and invoices", () => {
  it("asks for the invoice in the same question, and every property is required", () => {
    expect(SCHEMA.required).toContain("invoice"); expect(JSON.stringify(question({ name: "a.pdf", type: "application/pdf", bytes: new Uint8Array(1) }, "m"))).toContain("sellerVat");
    const look = (s: unknown): void => { if (!s || typeof s !== "object") return; const o = s as { type?: string; properties?: object; required?: string[]; additionalProperties?: boolean }; if (o.type === "object") { expect([...(o.required ?? [])].sort()).toEqual(Object.keys(o.properties ?? {}).sort()); expect(o.additionalProperties).toBe(false); } Object.values(o).forEach(look); };
    look(SCHEMA);
  });
  it("cleans what the service says", () => {
    const i = understandInvoice({ seller: "Lasipaks OÜ", sellerVat: "EE 100000002", number: "A-1", date: "2027-01-15", due: "no", iban: "EE47 1000 0010 2014 5685", currency: "EUR", net: "2135.60", vat: "512.54", total: "2648.14", about: "goods", credit: false, reverse: false, lines: [{ text: "OCC", quantity: "22.480", unit: "tonn", price: "95.00", net: null, vatRate: "24" }] })!;
    expect(i).toMatchObject({ vatNo: "EE100000002", due: null, total: 264814, lines: [{ qty: 22480, unit: "t", net: 213560, rate: 24, tax: "home" }] });
    expect(understandInvoice(null)).toBeNull(); expect(understandInvoice({ credit: true, total: "100", lines: [] })?.total).toBe(-10000);
    expect(understand({ status: "completed", output: [{ type: "message", content: [{ type: "output_text", text: JSON.stringify({ kind: "note", invoice: null }) }] }] })?.invoice).toBeNull();
  });
});

describe("books", () => {
  const sums = (e: { moves: { account: string; debit: number; credit: number }[] }) => Object.fromEntries(e.moves.map((m) => [m.account, m.debit - m.credit]));
  it("books purchases, sales and our own VAT, always balanced", () => {
    const buy = entryOfInvoice({ ...inv({ date: "2027-01-15", lines: [line({ net: 213560, rate: 24 })], net: 213560, vat: 51254, total: 264814 }), id: 1 }, "EE");
    expect(sums(buy)).toEqual({ "4010": 213560, "1510": 51254, "2010": -264814 });
    const eu = entryOfInvoice({ ...inv({ kind: "transport", date: "2027-01-15", lines: [line({ net: 30000, tax: "eu" })], total: 30000 }), id: 2 }, "EE");
    expect(sums(eu)).toEqual({ "4020": 30000, "1510": 7200, "2310": -7200, "2010": -30000 });
    const sale = entryOfInvoice({ ...inv({ way: "out", date: "2027-01-15", lines: [line({ net: 100000, rate: 24 })], vat: 24000, total: 124000 }), id: 3 }, "EE");
    expect(sums(sale)).toEqual({ "1200": 124000, "2310": -24000, "3010": -100000 });
    const odd = entryOfInvoice({ ...inv({ date: "2027-01-15", lines: [line({ net: 10000, rate: 24 })], total: 12401 }), id: 4 }, "EE"); expect(sums(odd)["5990"]).toBe(1);
    const credit = entryOfInvoice({ ...inv({ way: "out", date: "2027-01-15", lines: [line({ net: -100000, rate: 24 })], total: -124000 }), id: 5 }, "EE"); expect(sums(credit)).toEqual({ "3010": 100000, "2310": 24000, "1200": -124000 });
    for (const e of [buy, eu, sale, odd, credit]) expect(balanced(e.moves)).toBe(true);
  });
  it("books the bank and reckons the balance", () => {
    const r = { id: 1, date: "2027-01-20", party: "B", text: "", account: null };
    expect(sums(entryOfRow({ ...r, amount: 124000, pays: [{ way: "out", amount: 124000 }] }))).toEqual({ "1020": 124000, "1200": -124000 });
    expect(sums(entryOfRow({ ...r, amount: -500, account: "5800", pays: [] }))).toEqual({ "5800": 500, "1020": -500 });
    expect(sums(entryOfRow({ ...r, amount: -10000, pays: [{ way: "in", amount: 9000 }] }))).toEqual({ "2010": 9000, "1290": 1000, "1020": -10000 });
    const e = [entryOfInvoice({ ...inv({ way: "out", date: "2026-12-15", lines: [line({ net: 100000, rate: 24 })], total: 124000 }), id: 3 }, "EE"), entryOfRow({ ...r, amount: 124000, pays: [{ way: "out", amount: 124000 }] }), entryOfRow({ ...r, id: 2, amount: -500, account: "5800", pays: [] })];
    const jan = balance(e, "2027-01", "2027-01"); expect(jan.find((b) => b.account === "1200")).toMatchObject({ before: 124000, credit: 124000, after: 0 }); expect(jan.reduce((n, b) => n + b.after, 0)).toBe(0); expect(profit(jan, CHART)).toBe(-500); expect(profit(balance(e, "2026-12", "2027-01"), CHART)).toBe(99500);
  });
  it("refuses an entry that does not balance", () => { expect(balanced([{ account: "1010", debit: 5, credit: 0 }, { account: "1020", debit: 0, credit: 4 }])).toBe(false); expect(balanced([])).toBe(false); });
});
