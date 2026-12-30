// An invoice the way a person types it.

import { allowed, type Slack } from "./slack";
import { cleanDate, cleanText } from "./clean";
import { cleanIban } from "./iban";
import { INVOICE_KINDS, sumUp, TAXES, type InvoiceData, type InvoiceKind, type Line, type LoadForMoney, type PayBy, type Tax, type Way, weightOf } from "./invoice";
import { cleanAmount, cleanMoney, cleanPrice, fileAmount, filePrice, times, typedMoney } from "./money";
import { cleanUnit } from "./einvoice";

export const HEAD_KEYS = ["party", "code", "vatNo", "address", "country", "number", "date", "due", "iban", "reference", "net", "vat", "total"] as const;
export type HeadKey = (typeof HEAD_KEYS)[number];
export const LINE_KEYS = ["text", "loadId", "qty", "unit", "price", "net", "rate", "tax", "account"] as const;
export type LineKey = (typeof LINE_KEYS)[number];
export type TypedLine = Record<LineKey, string>;
export type TypedInvoice = { kind: string; head: Record<HeadKey, string>; lines: TypedLine[] };
export const typedLine = (over: Partial<TypedLine> = {}): TypedLine => ({ text: "", loadId: "", qty: "", unit: "t", price: "", net: "", rate: "", tax: "home", account: "", ...over });

export function toTyped(i: InvoiceData & { address?: string | null; country?: string | null }): TypedInvoice {
  return {
    kind: i.kind,
    head: { party: i.party ?? "", code: i.code ?? "", vatNo: i.vatNo ?? "", address: i.address ?? "", country: i.country ?? "", number: i.number ?? "", date: i.date ?? "", due: i.due ?? "", iban: i.iban ?? "", reference: i.reference ?? "", net: typedMoney(i.net), vat: typedMoney(i.vat), total: typedMoney(i.total) },
    lines: i.lines.map((l) => ({ text: l.text, loadId: l.loadId ? String(l.loadId) : "", qty: l.qty === null ? "" : fileAmount(l.qty), unit: l.unit, price: l.price === null ? "" : filePrice(l.price), net: typedMoney(l.net), rate: String(l.rate), tax: l.tax, account: l.account ?? "" })),
  };
}

const str = (v: unknown) => (typeof v === "string" ? v.slice(0, 1000) : "");
/** bad: what LADO does not understand, by its place: "date" or "0.qty". Then nothing is saved. */
export function cleanInvoice(way: Way, raw: unknown): { data: InvoiceData & { address: string | null; country: string | null }; bad: string[] } {
  const t = (raw ?? {}) as Partial<TypedInvoice>, head = (t.head ?? {}) as Partial<Record<HeadKey, unknown>>, bad: string[] = [];
  const get = <T>(key: string, v: string, clean: (v: string) => T | null): T | null => { if (!v.trim()) return null; const c = clean(v); if (c === null) bad.push(key); return c; };
  const lines = (Array.isArray(t.lines) ? t.lines : []).slice(0, 500).flatMap((x, n): Line[] => {
    const l = (x ?? {}) as Partial<Record<LineKey, unknown>>, s = (k: LineKey) => str(l[k]);
    if (!s("text").trim() && !s("net").trim() && !s("qty").trim() && !s("price").trim()) return [];
    const qty = get(`${n}.qty`, s("qty"), cleanAmount), price = get(`${n}.price`, s("price"), cleanPrice), typed = get(`${n}.net`, s("net"), cleanMoney), tax = (TAXES as readonly string[]).includes(s("tax")) ? (s("tax") as Tax) : "home";
    const net = typed ?? (qty !== null && price !== null ? times(qty, price) : null), rate = tax !== "home" ? 0 : get(`${n}.rate`, s("rate").replace("%", ""), (v) => { const r = Number(v.replace(",", ".")); return Number.isFinite(r) && r >= 0 && r <= 30 ? r : null; });
    if (net === null && !bad.some((b) => b.startsWith(`${n}.`))) bad.push(`${n}.net`);
    const loadId = Number(s("loadId"));
    return [{ text: cleanText(s("text")) ?? "", qty, unit: cleanUnit(s("unit") || null), price, net: net ?? 0, rate: rate ?? 0, tax, loadId: Number.isSafeInteger(loadId) && loadId > 0 ? loadId : null, account: /^\d{3,8}$/.test(s("account")) ? s("account") : null }];
  });
  const h = (k: HeadKey) => str(head[k]), sums = sumUp(lines);
  const net = way === "out" ? null : get("net", h("net"), cleanMoney), vat = way === "out" ? null : get("vat", h("vat"), cleanMoney), total = way === "out" ? null : get("total", h("total"), cleanMoney);
  return {
    data: {
      way, kind: (INVOICE_KINDS as readonly string[]).includes(String(t.kind)) ? (t.kind as InvoiceKind) : "goods",
      party: get("party", h("party"), cleanText), code: get("code", h("code"), cleanText), vatNo: get("vatNo", h("vatNo"), (v) => { const c = v.toUpperCase().replace(/[^A-Z0-9]/g, ""); return /^[A-Z]{2}[A-Z0-9]{2,13}$/.test(c) ? c : null; }),
      address: get("address", h("address"), cleanText), country: /^[A-Z]{2}$/.test(h("country")) ? h("country") : null,
      number: get("number", h("number"), cleanText), date: get("date", h("date"), cleanDate), due: get("due", h("due"), cleanDate), iban: get("iban", h("iban"), cleanIban), reference: get("reference", h("reference"), (v) => v.replace(/\s/g, "").slice(0, 35) || null),
      currency: "EUR", net: net ?? (lines.length ? sums.net : null), vat: vat ?? (lines.length ? sums.vat : null), total: total ?? (lines.length ? sums.total : null), lines,
    },
    bad,
  };
}

/** One line of an invoice held against its load. null: LADO does not know it, so there is nothing to compare. */
export type Held = { key: "weight" | "price" | "sum"; is: number | null; was: number | null; same: boolean | null };
export function hold(kind: InvoiceKind, l: Line, load: LoadForMoney | undefined, by: { payBy: PayBy; slack: Slack }): Held[] {
  const kg = l.qty === null ? null : l.unit === "kg" ? Math.round(l.qty / 1000) : l.unit === "t" ? l.qty : null, price = l.price === null ? null : l.unit === "kg" ? l.price * 1000 : l.price;
  const row = (key: Held["key"], is: number | null, was: number | null, slack = 0): Held => ({ key, is, was, same: is === null || was === null ? null : Math.abs(is - was) <= slack });
  if (!load || kind === "other") return [row("sum", l.net, null)];
  if (kind === "transport") return [row("sum", l.net, load.agreed.haul === null ? null : Math.round(load.agreed.haul / 100), 2)];
  const weight = weightOf(load, by.payBy), agreed = load.agreed.buy, slack = weight === null ? 0 : allowed(by.slack, weight), was = weight !== null && agreed !== null ? times(weight, agreed) : null;
  return [row("weight", kg, weight, slack), row("price", price, agreed), row("sum", l.net, was, kg !== null && weight !== null && Math.abs(kg - weight) <= slack && price === agreed ? Infinity : 2)];
}
