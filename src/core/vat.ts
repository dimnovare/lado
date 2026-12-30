// VAT of Estonia and Latvia as it stood on 30 December 2026. LADO proposes, the bookkeeper decides.

import type { InvoiceData, InvoiceKind, Line, Tax } from "./invoice";
import { taxOf } from "./money";

const EU = new Set("AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE".split(" "));
export const inEu = (country: string | null) => !!country && EU.has(country);
/** Every rate with the day it began to count; the first one of a day is the usual one. */
const RATES: Record<string, [from: string, rates: number[]][]> = {
  EE: [["2025-07-01", [24, 13, 9]], ["2025-01-01", [22, 13, 9]], ["2024-01-01", [22, 9, 5]], ["2009-07-01", [20, 9, 5]]],
  LV: [["2018-01-01", [21, 12, 5]]],
};
export const ratesOn = (country: string, date: string): number[] => RATES[country]?.find(([from]) => date >= from)?.[1] ?? [];
export const usualRate = (country: string, date: string) => ratesOn(country, date)[0] ?? 0;

const METAL = /^(020110|1202?0[1-4]|12010[1-4]|150104|16011[78]|1704(0[1-7]|11)|19100[12]|19120[23]|200140)$/, ELECTRIC = /^(1602\d\d|1606\d\d|20013[3-6]|160104|160106)$/, WOOD = /^(0301\d\d|191207|170201|200138|150103)$/;
/** Waste for which the buyer reckons the VAT when both are registered in this country. Paper, plastic, glass and textile are not among it. */
export const buyerReckons = (country: string, wasteCode: string | null) => { const c = (wasteCode ?? "").replace(/\D/g, ""); return country === "EE" ? METAL.test(c) : country === "LV" ? METAL.test(c) || ELECTRIC.test(c) || WOOD.test(c) : false; };

/** What fits a sale. from and to: where the goods start and end. */
export function taxOfSale(s: { us: string; buyerVat: string | null; from: string | null; to: string | null; wasteCode: string | null; goods: boolean }): Tax {
  const buyer = s.buyerVat?.slice(0, 2).replace("EL", "GR") ?? null, leaves = s.goods ? !!s.to && s.to !== (s.from ?? s.us) : buyer !== null && buyer !== s.us;
  if (!leaves) return s.goods && s.buyerVat && buyerReckons(s.us, s.wasteCode) ? "reverse" : "home";
  if (s.goods && !inEu(s.to)) return "export";
  return buyer && buyer !== s.us && inEu(buyer) ? "eu" : "home";
}
/** A purchase without VAT from a seller in another EU country is one where we reckon the VAT ourselves. */
export function settleTax<T extends InvoiceData>(i: T, country: string): T {
  const from = i.vatNo?.slice(0, 2).replace("EL", "GR") ?? null, abroad = i.way === "in" && !!from && from !== country && inEu(from);
  return abroad ? { ...i, lines: i.lines.map((l) => (l.rate === 0 && (l.tax === "free" || l.tax === "reverse") ? { ...l, tax: "eu" as const } : l)) } : i;
}
export const rateFor = (tax: Tax, country: string, date: string) => (tax === "home" ? usualRate(country, date) : 0);

/** What has to be printed when there is no VAT on a line. */
export function taxWords(tax: Tax, country: string, goods: boolean): string | null {
  if (tax === "eu") return goods ? `VAT 0 %, intra-Community supply, Article 138 of Directive 2006/112/EC${country === "EE" ? " (KMS § 15(3) p 2)" : ""}` : `VAT 0 %, reverse charge${country === "EE" ? " / pöördmaksustamine" : country === "LV" ? " / nodokļa apgrieztā maksāšana" : ""}, Article 196 of Directive 2006/112/EC`;
  if (tax === "reverse") return country === "LV" ? "nodokļa apgrieztā maksāšana / reverse charge" : "pöördmaksustamine / reverse charge";
  if (tax === "export") return `VAT 0 %, export, Article 146 of Directive 2006/112/EC`;
  return null;
}

export type Booked = InvoiceData & { id: number };
/** The day that decides the month: the day on the invoice. */
export const monthOf = (i: { date: string | null }) => i.date?.slice(0, 7) ?? "";
/** Purchases where we reckon the VAT ourselves: it is owed and taken back at once. */
export const ownVat = (l: Pick<Line, "tax" | "net">, country: string, date: string) => (l.tax === "eu" || l.tax === "reverse" ? taxOf(l.net, usualRate(country, date)) : 0);

/** Net and VAT of an invoice by rate and by the way of VAT. The VAT printed on the invoice wins over our own reckoning when there is one rate. */
export function parts(i: InvoiceData): { rate: number; tax: Tax; net: number; vat: number }[] {
  const by = new Map<string, { rate: number; tax: Tax; net: number; vat: number }>();
  for (const l of i.lines) { const k = `${l.tax} ${l.rate}`, p = by.get(k) ?? { rate: l.rate, tax: l.tax, net: 0, vat: 0 }; p.net += l.net; by.set(k, p); }
  const out = [...by.values()].map((p) => ({ ...p, vat: taxOf(p.net, p.rate) })), taxed = out.filter((p) => p.rate > 0);
  if (taxed.length === 1 && i.vat !== null && Math.abs(i.vat - taxed[0].vat) <= Math.max(2, i.lines.length)) taxed[0].vat = i.vat;
  return out;
}

export const BOXES = ["1", "1¹", "1²", "2", "2¹", "2²", "3", "3.1", "3.1.1", "3.2", "4", "5", "6", "6.1", "7", "7.1", "8", "9", "12", "13"] as const;
export type Box = (typeof BOXES)[number];
const RATE_BOX: Record<number, Box> = { 24: "1", 20: "1¹", 22: "1²", 9: "2", 5: "2¹", 13: "2²" };
export const goodsKind = (k: InvoiceKind) => k === "goods";

/** The Estonian return for months up to March 2027, box by box. Cars, fixed assets, imports and corrections are not in it. */
export function boxes(invoices: Booked[], country = "EE"): Record<Box, number> {
  const b = Object.fromEntries(BOXES.map((x) => [x, 0])) as Record<Box, number>, by: Record<number, number> = {};
  const owed = (rate: number, net: number) => { if (RATE_BOX[rate]) { b[RATE_BOX[rate]] += net; by[rate] = (by[rate] ?? 0) + net; } };
  for (const i of invoices) for (const p of parts(i)) {
    const goods = goodsKind(i.kind), usual = usualRate(country, i.date ?? "");
    if (i.way === "out") {
      if (p.tax === "home") owed(p.rate, p.net);
      else if (p.tax === "eu") { b["3"] += p.net; b["3.1"] += p.net; if (goods) b["3.1.1"] += p.net; }
      else if (p.tax === "export") { b["3"] += p.net; b["3.2"] += p.net; }
      else if (p.tax === "reverse") b["9"] += p.net;
      else b["8"] += p.net;
    } else if (p.tax === "home") b["5"] += p.vat;
    else if (p.tax === "eu" || p.tax === "reverse") {
      owed(usual, p.net); b["5"] += taxOf(p.net, usual);
      if (p.tax === "eu") { b["6"] += p.net; if (goods) b["6.1"] += p.net; } else { b["7"] += p.net; if (goods) b["7.1"] += p.net; }
    }
  }
  b["4"] = Object.entries(by).reduce((n, [rate, net]) => n + taxOf(net, Number(rate)), 0);
  const pay = b["4"] - b["5"];
  if (pay >= 0) b["12"] = pay; else b["13"] = -pay;
  return b;
}

/** One row of the Estonian return from April 2027. M sales, S purchases where we owe the VAT, O the VAT we take back. */
export type VatRow = { set: "M" | "S" | "O"; code: string; id: "100" | "103" | "200"; party: string; partyCode: string | null; country: string | null; amount: number; rate: number; number: string | null; date: string | null; total: number | null; invoiceId: number };
export function vatRows(invoices: Booked[], country = "EE"): VatRow[] {
  const out: VatRow[] = [];
  for (const i of invoices) for (const p of parts(i)) {
    const goods = goodsKind(i.kind), usual = usualRate(country, i.date ?? ""), abroad = p.tax === "eu", foreign = i.vatNo && i.vatNo.slice(0, 2) !== country ? i.vatNo.slice(0, 2).replace("EL", "GR") : null;
    const row = (set: VatRow["set"], code: string, amount: number, rate: number) => out.push({ set, code, id: abroad || i.code ? "100" : "200", party: i.party ?? "", partyCode: abroad ? i.vatNo : i.code, country: abroad ? foreign : null, amount, rate, number: i.number, date: i.date, total: i.total, invoiceId: i.id });
    if (i.way === "out") row("M", { home: "M_101", eu: goods ? "M_201" : "M_202", export: "M_208", reverse: "M_105", free: "M_301" }[p.tax], p.net, p.rate);
    else if (p.tax === "home") { if (p.vat) row("O", "O_101", p.vat, p.rate); }
    else if (p.tax === "eu") { row("S", goods ? "S_101" : "S_102", p.net, usual); row("O", goods ? "O_401" : "O_402", taxOf(p.net, usual), usual); }
    else if (p.tax === "reverse") { row("S", goods ? "S_105" : "S_104", p.net, usual); row("O", goods ? "O_405" : "O_404", taxOf(p.net, usual), usual); }
  }
  return out;
}
/** Partners whose invoices of one month make 1000 € or more without VAT have to be named one by one. */
export function named(invoices: Booked[], way: "in" | "out"): { party: string; code: string | null; invoices: Booked[]; net: number }[] {
  const by = new Map<string, { party: string; code: string | null; invoices: Booked[]; net: number }>();
  for (const i of invoices) {
    const local = i.lines.some((l) => l.tax === "home" || l.tax === "reverse");
    if (i.way !== way || !local) continue;
    const k = i.code ?? i.party ?? "", p = by.get(k) ?? { party: i.party ?? "", code: i.code, invoices: [], net: 0 };
    p.invoices.push(i); p.net += i.lines.reduce((n, l) => n + l.net, 0); by.set(k, p);
  }
  return [...by.values()].filter((p) => Math.abs(p.net) >= 100_000).sort((a, b) => b.net - a.net);
}

/** The same month without any country's form: VAT on what we sold and reckoned ourselves, VAT we paid, and the rest. */
export function vatSums(invoices: Booked[], country: string): { rows: { rate: number; net: number; vat: number }[]; own: number; back: number; pay: number } {
  const by = new Map<number, { rate: number; net: number; vat: number }>(); let own = 0, back = 0;
  for (const i of invoices) {
    for (const p of parts(i)) if (i.way === "out") { const r = by.get(p.rate) ?? { rate: p.rate, net: 0, vat: 0 }; r.net += p.net; r.vat += p.vat; by.set(p.rate, r); } else back += p.vat;
    if (i.way === "in") own += i.lines.reduce((n, l) => n + ownVat(l, country, i.date ?? ""), 0);
  }
  const rows = [...by.values()].sort((a, b) => b.rate - a.rate);
  return { rows, own, back: back + own, pay: rows.reduce((n, r) => n + r.vat, 0) - back };
}
