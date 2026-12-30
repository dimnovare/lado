import "server-only";
// Fills a practice company with three weeks of invented work, so that every page has something to show.
// Every company here is made up. The names say so: näidis, paraugs, pavyzdys and przykład mean "sample".

import { eq } from "drizzle-orm";
import { partyKey } from "@/core/cards";
import { emptyInvoice, emptyLine, sumUp, type InvoiceData, type InvoiceKind, type Line } from "@/core/invoice";
import { fileMoney, times } from "@/core/money";
import { PARTS } from "@/core/people";
import type { Table } from "@/core/match";
import { simplePdf, type PdfLine } from "@/core/simple-pdf";
import { arrive, planLoads, saveDeal, saveYard, setLimit, stepDeal } from "./deals";
import { decide, saveOwn, takeInvoice, takeStatement, writeSale } from "./money";
import type { Db } from "./open";
import { addPaper, savePrefs } from "./papers";
import { invoices, loads, parties } from "./schema";
import { addLoad, finishImport, getImport, listLoads, saveLoad, startImport } from "./work";

const DAY = 86_400_000, day = (n = 0) => new Date(Date.now() + n * DAY).toISOString().slice(0, 10), said = (d: string | null) => (d ?? "").split("-").reverse().join(".");
const PARTIES = [
  { name: "Näidis Paber OÜ", code: "10000001", vatNo: "EE100000001", address: "Näidise 1, Tallinn", email: "arved@example.com", banks: ["EE471000001020145685"], days: 14 },
  { name: "Näidis Kile OÜ", code: "10000002", vatNo: "EE100000002", address: "Näidise 2, Maardu", email: "kile@example.com", banks: ["EE382200221020145685"], days: 14 },
  { name: "Paraugs Transports SIA", code: "40000000001", vatNo: "LV40000000001", address: "Parauga iela 3, Rīga", email: "rekini@example.com", banks: ["EE471000001020145685"], days: 30 },
  { name: "Przykład Papier Sp. z o.o.", code: "5000000004", vatNo: "PL5000000004", address: "ul. Przykładowa 4, Warszawa", email: "faktury@example.com", banks: [], days: 14 },
  { name: "Pavyzdys Plastikas UAB", code: "300000005", vatNo: "LT100000005", address: "Pavyzdžio g. 5, Kaunas", email: "saskaitos@example.com", banks: [], days: 30 },
  { name: "Näidis Tehas OÜ", code: "10000006", vatNo: "EE100000006", address: "Näidise 6, Kivilinn", email: "tehas@example.com", banks: [], days: 14 },
];

export async function fillPractice(db: Db, companyId: number, us: string, table: Table | null, who: string): Promise<void> {
  await savePrefs(db, companyId, { parts: [...PARTS] });
  await saveOwn(db, companyId, { code: "10000000", vatNo: "EE100000000", address: "Näidise 10", town: "Tartu", zip: "50000", iban: "EE471000001020145685", bank: "Näidis Pank", email: "arved@example.com", phone: null });
  await db.insert(parties).values(PARTIES.map((p) => ({ ...p, companyId, key: partyKey(p.name) })));

  // The table is about one month. It is moved so that its last loads left yesterday.
  if (table) {
    const at = (c: unknown) => (c instanceof Date ? c.getTime() : typeof c === "string" && /^\d{4}-\d\d-\d\d$/.test(c) ? Date.parse(c) : null), days = table.rows.flat().map(at).filter((d) => d !== null);
    const back = days.length ? Math.max(...days) - Date.parse(day(-1)) : 0;
    const file = await startImport(db, companyId, "practice-table.xlsx", { ...table, rows: table.rows.map((r) => r.map((c) => { const d = at(c); return d === null ? c : new Date(d - back).toISOString().slice(0, 10); })) });
    await finishImport(db, companyId, file, (await getImport(db, companyId, file))!.matches.map((m) => m.field), { same: {}, unit: null });
  }
  const deal = async (d: Parameters<typeof saveDeal>[3], yes = true) => { const r = await saveDeal(db, companyId, null, d, who); if ("bad" in r) return 0; if (yes) await stepDeal(db, companyId, r.id, "yes", who); return r.id; };
  const occ = { material: "Cardboard", wasteCode: "15 01 01" }, film = { material: "LDPE film", wasteCode: "15 01 02" };
  const deals: [number, string, string][] = [
    [await deal({ ref: "2701", ...occ, kg: "250", until: day(60), seller: "Näidis Paber OÜ", fromPlace: "Tallinn", buyer: "Näidis Tehas OÜ", toPlace: "Kivilinn", toCountry: "EE", buy: "95", sell: "118", haul: "210" }), "Näidis Paber OÜ", "Näidis Tehas OÜ"],
    [await deal({ ref: "2702", ...film, kg: "300", until: day(75), seller: "Näidis Kile OÜ", fromPlace: "Maardu", buyer: "Pavyzdys Plastikas UAB", toPlace: "Kaunas", buy: "210", sell: "305", haul: "640" }), "Näidis Kile OÜ", "Pavyzdys Plastikas UAB"],
    [await deal({ ref: "2703", ...occ, kg: "400", until: day(40), seller: "Paraugs Papīrs SIA", fromPlace: "Riga", buyer: "Przykład Papier Sp. z o.o.", toPlace: "Warszawa", buy: "90", sell: "148", haul: "780" }), "Paraugs Papīrs SIA", "Przykład Papier Sp. z o.o."],
  ];
  await deal({ ref: "2704", material: "Pallets, wood", wasteCode: "15 01 03", kg: "120", until: day(90), seller: "Vana Karp OÜ (näidis)", fromPlace: "Tartu", buyer: "Näidis Tselluloos OÜ", toPlace: "Narva", buy: "12", sell: "31", haul: "190" }, false);
  let all = await listLoads(db, companyId);
  for (const l of all) { const d = deals.find(([, s, b]) => l.sender === s && l.receiver === b); if (d?.[0]) await db.update(loads).set({ dealId: d[0] }).where(eq(loads.id, l.id)); }

  // The yard in Tartu: what came there and what left.
  const yard = await saveYard(db, companyId, null, { name: "Tartu", place: "Tartu, Näidise 10" });
  if (yard) for (const [code, t] of [["150101", "120"], ["150102", "30"], ["191201", "80"]]) await setLimit(db, companyId, yard, code, t);
  for (const [n, name, code, kg] of [[-17, "Cardboard", "150101", 18400], [-15, "LDPE film", "150102", 11900], [-12, "Cardboard", "150101", 21200], [-9, "Newspapers", "191201", 23800], [-6, "LDPE film", "150102", 12600], [-4, "Cardboard", "150101", 19700]] as const)
    await addLoad(db, companyId, { ref: `T${20 + n}`, date: day(n), sender: "Vana Karp OÜ (näidis)", fromPlace: "Tartu", fromCountry: "EE", receiver: us, toPlace: "Tartu, Näidise 10", toCountry: "EE", material: name, wasteCode: code, kg: String(kg), carrier: "Näidis Veod OÜ", truck: "087 RSN" });

  // Trucks for the coming days.
  if (deals[1][0]) {
    await planLoads(db, companyId, deals[1][0], [day(1), day(2), day(4)]);
    const [first] = (await listLoads(db, companyId, true)).filter((l) => l.planned).sort((a, b) => (a.date ?? "").localeCompare(b.date ?? ""));
    if (first) await saveLoad(db, companyId, first.id, { truck: "087 RSN", trailer: "554 KLM", carrier: "Näidis Veod OÜ" });
  }
  all = (await listLoads(db, companyId)).sort((a, b) => (a.date ?? "").localeCompare(b.date ?? ""));
  // Signed papers are back for everything but a few loads.
  for (const l of all.filter((x) => x.date && x.date < day(-3)).slice(0, -3))
    await addPaper(db, companyId, { name: `CMR ${l.ref}.pdf`, type: "application/pdf", kind: "note", loadId: l.id, words: `CMR ${l.ref} ${said(l.date)}`, bytes: simplePdf([["CMR", 50, 60, 20, true], [`${l.ref}, ${said(l.date)}`, 50, 90], [`${l.sender}, ${l.fromPlace}`, 50, 120], [`${l.receiver}, ${l.toPlace}`, 50, 140], [`${l.material}, ${l.kg} kg, ${l.truck ?? ""}`, 50, 160], ["Received in good order", 50, 220], ["(signed)", 50, 250, 14, true]]) });

  /* ---------- invoices ---------- */
  const of = (sender: string, receiver: string) => all.filter((l) => l.sender === sender && l.receiver === receiver && l.kg && l.kg < 40_000 && l.date);
  const bill = async (b: { party: string; number: string; date: string; kind: InvoiceKind; lines: Partial<Line>[]; step?: "yes" }) => {
    const card = PARTIES.find((p) => p.name === b.party), lines = b.lines.map((l) => ({ ...emptyLine(), ...l })), due = new Date(Date.parse(b.date) + (card?.days ?? 7) * DAY).toISOString().slice(0, 10);
    const data: InvoiceData = { ...emptyInvoice(), kind: b.kind, party: b.party, code: card?.code ?? null, vatNo: card?.vatNo ?? null, iban: card?.banks[0] ?? "EE382200221020145685", number: b.number, date: b.date, due, lines, ...sumUp(lines) };
    const text: PdfLine[] = [[`Invoice ${b.number}`, 50, 70, 22, true], [b.party, 50, 105, 12, true], [card?.address ?? "", 50, 122], [`To: ${us}`, 50, 150], [`Date ${said(b.date)}`, 400, 105], [`Pay by ${said(due)}`, 400, 122], ...lines.flatMap((l, n): PdfLine[] => [[l.text, 50, 210 + n * 22], [`${l.qty === null ? "" : `${l.qty / 1000} ${l.unit}`}`, 330, 210 + n * 22], [l.price === null ? "" : (l.price / 10000).toFixed(2), 410, 210 + n * 22], [fileMoney(l.net), 480, 210 + n * 22]]), ["Net", 400, 250 + lines.length * 22], [fileMoney(data.net!), 480, 250 + lines.length * 22], ["VAT", 400, 270 + lines.length * 22], [fileMoney(data.vat!), 480, 270 + lines.length * 22], ["Total EUR", 400, 294 + lines.length * 22, 12, true], [fileMoney(data.total!), 480, 294 + lines.length * 22, 12, true], [`Account ${data.iban}`, 50, 780]];
    const paper = await addPaper(db, companyId, { name: `${b.number}.pdf`, type: "application/pdf", kind: "invoice", words: text.map(([t]) => t).join("\n"), bytes: simplePdf(text, [[50, 190, 545, 190], [50, 222 + lines.length * 22, 545, 222 + lines.length * 22]]) });
    const id = await takeInvoice(db, companyId, data, { source: "service", paperId: paper.id });
    if (b.step) await decide(db, companyId, id, "yes", who);
    return { id, total: data.total!, number: b.number, party: b.party, iban: data.iban! };
  };
  const goods = (l: (typeof all)[number], price: number, kg = l.kg!): Partial<Line> => ({ text: `${l.material}, ${l.ref}, ${said(l.date)}`, qty: kg, price, net: times(kg, price), rate: 24 });
  const paper = of("Näidis Paber OÜ", "Näidis Tehas OÜ").filter((l) => l.material === "Cardboard"), kile = of("Näidis Kile OÜ", "Pavyzdys Plastikas UAB"), riga = of("Paraugs Papīrs SIA", "Przykład Papier Sp. z o.o.");
  // What the receivers weighed: one load as on every other day, one with a lot missing.
  if (paper[1]) await arrive(db, companyId, paper[1].id, paper[1].date!, paper[1].kg! - 20);
  if (kile[0]) await arrive(db, companyId, kile[0].id, kile[0].date!, kile[0].kg! - 420);
  const paid = paper[0] && (await bill({ party: "Näidis Paber OÜ", number: "NP-0311", date: day(-16), kind: "goods", lines: [goods(paper[0], 950000)], step: "yes" }));
  if (paper.length > 2) await bill({ party: "Näidis Paber OÜ", number: "NP-0327", date: day(-5), kind: "goods", lines: [goods(paper[1], 950000), goods(paper[2], 950000)] });
  if (kile.length > 1) await bill({ party: "Näidis Kile OÜ", number: "2027-118", date: day(-9), kind: "goods", lines: [goods(kile[0], 2100000)], step: "yes" });
  if (kile.length > 1) await bill({ party: "Näidis Kile OÜ", number: "2027-124", date: day(-4), kind: "goods", lines: [goods(kile[1], 2100000, kile[1].kg! + 840)] });
  if (riga[0]) await bill({ party: "Paraugs Transports SIA", number: "PT-0417", date: day(-6), kind: "transport", lines: [{ text: `Transport Riga - Warszawa, order ${riga[0].ref}, truck ${riga[0].truck}`, qty: 1000, unit: "pcs", price: 8600000, net: 86000, rate: 0, tax: "eu" }] });
  const rent = await bill({ party: "Näidis Kinnisvara OÜ", number: "K-88", date: day(-8), kind: "other", lines: [{ text: "Office rent", net: 48000, rate: 24, account: "5020" }], step: "yes" });

  const words = (l: { material: string | null; ref: string | null; date: string | null; truck: string | null }) => [l.material, l.ref, said(l.date), l.truck].filter(Boolean).join(", ");
  const sales: { id: number; total: number; number: string; reference: string | null }[] = [];
  for (const [list, n] of [[riga.slice(0, 2), -18], [paper.slice(0, 2), -11], [kile.slice(0, 2), -9]] as const) {
    const id = list.length ? await writeSale(db, companyId, list.map((l) => l.id), who, words, day(n)) : null;
    if (id) { const [i] = await db.select().from(invoices).where(eq(invoices.id, id)); sales.push({ id, total: i.total ?? 0, number: i.number ?? "", reference: i.reference }); }
  }
  const row = (n: number, amount: number, party: string | null, text: string, more: { iban?: string; reference?: string | null } = {}) => ({ key: `practice-${n}-${amount}`, date: day(n), amount, currency: "EUR", own: null, party, iban: more.iban ?? null, reference: more.reference ?? null, text, e2e: null });
  await takeStatement(db, companyId, [
    ...(paid ? [row(-7, -paid.total, paid.party, `Invoice ${paid.number}`, { iban: paid.iban })] : []), ...(sales[1] ? [row(-3, sales[1].total, "Näidis Tehas OÜ", `Arve ${sales[1].number}`, { reference: sales[1].reference })] : []),
    row(-2, -rent.total, "Näidis Kinnisvara OÜ", "Rent"), row(-2, -350, null, "Service fee"), row(-1, -6240, "Näidis Tankla OÜ", "Card payment, fuel"),
  ], who);
}
