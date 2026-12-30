// An invoice, from whatever paper or file it came, in one form. And what LADO finds when it holds it against the loads.

import { allowed, slackFor, type Slacks } from "./slack";
import { partyKey } from "./cards";
import { cleanIban, referenceOk } from "./iban";
import { taxOf, times } from "./money";
import { ratesOn } from "./vat";

/** in: somebody wants money from us. out: we want money from somebody. */
export type Way = "in" | "out";
export const INVOICE_KINDS = ["goods", "transport", "other"] as const;
export type InvoiceKind = (typeof INVOICE_KINDS)[number];
/** wait: a person has to say yes or no. no: we will not pay this. */
export const INVOICE_STEPS = ["wait", "yes", "no"] as const;
export type InvoiceStep = (typeof INVOICE_STEPS)[number];
/** Why there is no VAT on a line, or how it is reckoned. home: our own rate. eu: to or from another EU country. reverse: the buyer reckons it at home. export: outside the EU. free: exempt or not registered. */
export const TAXES = ["home", "eu", "reverse", "export", "free"] as const;
export type Tax = (typeof TAXES)[number];

export type Line = { text: string; qty: number | null; unit: string; price: number | null; net: number; rate: number; tax: Tax; loadId: number | null; account: string | null };
export type InvoiceData = {
  way: Way; kind: InvoiceKind; number: string | null; date: string | null; due: string | null;
  party: string | null; code: string | null; vatNo: string | null; iban: string | null; reference: string | null;
  currency: string; net: number | null; vat: number | null; total: number | null; lines: Line[];
};
export const emptyInvoice = (way: Way = "in"): InvoiceData => ({ way, kind: "goods", number: null, date: null, due: null, party: null, code: null, vatNo: null, iban: null, reference: null, currency: "EUR", net: null, vat: null, total: null, lines: [] });
export const emptyLine = (): Line => ({ text: "", qty: null, unit: "t", price: null, net: 0, rate: 0, tax: "home", loadId: null, account: null });

/** Sums of the lines; VAT is reckoned for each rate, the way the law and the e-invoice rules want it. */
export function sumUp(lines: Line[]): { net: number; vat: number; total: number } {
  const byRate = new Map<number, number>();
  for (const l of lines) byRate.set(l.rate, (byRate.get(l.rate) ?? 0) + l.net);
  const net = lines.reduce((n, l) => n + l.net, 0), vat = [...byRate].reduce((n, [rate, sum]) => n + taxOf(sum, rate), 0);
  return { net, vat, total: net + vat };
}

/** Prices agreed for a load, in ten-thousandths: buying and selling for a tonne, transport for the load. */
export type Agreed = { buy: number | null; sell: number | null; haul: number | null };
export type LoadForMoney = { id: number; ref: string | null; date: string | null; sender: string | null; receiver: string | null; carrier: string | null; truck: string | null; trailer: string | null; ticket: string | null; material: string | null; fromPlace: string | null; toPlace: string | null; kg: number | null; there: number | null; agreed: Agreed };
export type PayBy = "sent" | "there";
export const weightOf = (l: Pick<LoadForMoney, "kg" | "there">, by: PayBy) => (by === "there" ? (l.there ?? l.kg) : l.kg);

const squash = (s: string) => s.toUpperCase().replace(/[^\p{L}\p{N}]/gu, "");
const wordsOf = (s: string) => new Set(s.split(/[^\p{L}\p{N}/-]+/u).flatMap((w) => [w, ...w.split(/[-/]/)]).map(squash).filter(Boolean));
/** The load a line is about: by its number, by the weighing ticket, or by truck and day, or by weight and truck. Only one single answer counts. */
export function loadOf(line: Pick<Line, "text" | "qty" | "unit">, loads: LoadForMoney[]): LoadForMoney | null {
  const words = wordsOf(line.text), flat = squash(line.text), kg = line.qty === null ? null : line.unit === "kg" ? line.qty / 1000 : line.unit === "t" ? line.qty : null;
  const only = (list: LoadForMoney[]) => (list.length === 1 ? list[0] : null);
  const long = (x: string | null, least: number) => x !== null && squash(x).length >= least && words.has(squash(x));
  const byRef = loads.filter((l) => long(l.ref, 3) || long(l.ticket, 4));
  if (byRef.length === 1) return byRef[0];
  // One number may stand for several trucks of one deal; then the truck or the weight decides.
  const pool = byRef.length ? byRef : loads;
  const truck = (l: LoadForMoney) => [l.truck, l.trailer].some((p) => p && squash(p).length >= 5 && flat.includes(squash(p)));
  const day = (l: LoadForMoney) => !!l.date && [l.date, l.date.split("-").reverse().join("."), l.date.split("-").reverse().join("/")].some((d) => line.text.includes(d));
  const heavy = (l: LoadForMoney) => kg !== null && kg > 500 && (l.kg === kg || l.there === kg);
  return only(pool.filter((l) => truck(l) && day(l))) ?? only(pool.filter((l) => truck(l) && heavy(l))) ?? (byRef.length ? only(pool.filter(heavy)) ?? only(pool.filter(truck)) : only(pool.filter((l) => heavy(l) && day(l))));
}

/** stop: this has to be answered. look: worth knowing. */
export type FindingKey = "twice" | "bank" | "ibanWrong" | "refWrong" | "stranger" | "sums" | "vat" | "noNumber" | "noDate" | "noParty" | "noTotal" | "noLoad" | "weight" | "price" | "haul" | "loadTwice" | "noPrice" | "closed" | "rate";
export type Finding = { key: FindingKey; level: "stop" | "look"; line?: number; is?: number; was?: number; more?: number; text?: string; loadId?: number };
/** These are holes, not differences: they have to be filled, not accepted. */
export const HOLES: FindingKey[] = ["noParty", "noNumber", "noDate", "noTotal", "closed", "ibanWrong"];
export type Known = {
  loads: LoadForMoney[];
  /** Companies LADO knows, with the bank accounts they had before. */
  parties: Map<string, { banks: string[] }>;
  /** Other invoices of the company. */
  others: { id: number; way: Way; number: string | null; party: string | null; total: number | null; date: string | null; kind: InvoiceKind; step: InvoiceStep; loadIds: number[] }[];
  country: string; payBy: PayBy; closedTo: string | null;
  /** How far the weight may be off before a person hears about it. */
  slacks: Slacks;
};

/** Everything a careful bookkeeper would look at. No finding means there is nothing to compare by eye. */
export function lookOver(inv: InvoiceData & { id?: number }, known: Known): Finding[] {
  const out: Finding[] = [], add = (key: FindingKey, level: Finding["level"], more: Partial<Finding> = {}) => out.push({ key, level, ...more });
  if (!inv.party) add("noParty", "stop");
  if (!inv.number) add("noNumber", "stop");
  if (!inv.date) add("noDate", "stop");
  if (inv.total === null) add("noTotal", "stop");
  const others = known.others.filter((o) => o.id !== inv.id && o.way === inv.way && o.step !== "no"), us = inv.party ? partyKey(inv.party) : "";
  const same = others.find((o) => o.party && partyKey(o.party) === us && ((inv.number && o.number && squash(o.number) === squash(inv.number)) || (!inv.number && o.total === inv.total && o.date === inv.date)));
  if (same) add("twice", "stop", { text: same.number ?? undefined });
  if (inv.date && known.closedTo && inv.date.slice(0, 7) <= known.closedTo) add("closed", "stop", { text: inv.date.slice(0, 7) });

  if (inv.way === "in") {
    const party = known.parties.get(us);
    if (inv.party && !party && !known.loads.some((l) => [l.sender, l.carrier].some((n) => n && partyKey(n) === us))) add("stranger", "look");
    if (inv.iban && !cleanIban(inv.iban)) add("ibanWrong", "stop", { text: inv.iban });
    else if (inv.iban && party?.banks.length && !party.banks.includes(inv.iban)) add("bank", "stop", { text: party.banks.at(-1) });
    if (inv.reference && known.country === "EE" && /^\d+$/.test(inv.reference) && inv.iban?.startsWith("EE") && !referenceOk(inv.reference)) add("refWrong", "stop", { text: inv.reference });
  }

  // A cent for every line is rounding, not a mistake.
  const loose = Math.max(2, inv.lines.length);
  if (inv.lines.length && inv.net !== null) { const sum = inv.lines.reduce((n, l) => n + l.net, 0); if (Math.abs(sum - inv.net) > loose) add("sums", "stop", { is: inv.net, was: sum }); }
  if (inv.net !== null && inv.vat !== null && inv.total !== null && Math.abs(inv.net + inv.vat - inv.total) > loose) add("sums", "stop", { is: inv.total, was: inv.net + inv.vat });
  if (inv.lines.length && inv.vat !== null) { const vat = sumUp(inv.lines).vat; if (Math.abs(vat - inv.vat) > loose) add("vat", "stop", { is: inv.vat, was: vat }); }
  if (inv.date) { const rates = ratesOn(known.country, inv.date); for (const rate of new Set(inv.lines.filter((l) => l.tax === "home").map((l) => l.rate))) if (rates.length && !rates.includes(rate)) add("rate", "look", { is: rate, was: rates[0] }); }

  let found = 0; const slack = slackFor(known.slacks, inv.party);
  inv.lines.forEach((l, line) => {
    if (l.price !== null && l.qty !== null && Math.abs(times(l.qty, l.price) - l.net) > 2) add("sums", "stop", { line, is: l.net, was: times(l.qty, l.price) });
    const load = l.loadId === null ? undefined : known.loads.find((x) => x.id === l.loadId);
    if (!load) return;
    found++;
    const again = others.find((o) => o.kind === inv.kind && o.loadIds.includes(load.id)) ?? (inv.lines.findIndex((x) => x.loadId === l.loadId) < line ? { number: inv.number } : undefined);
    if (again) add("loadTwice", "stop", { line, loadId: load.id, text: again.number ?? undefined });
    if (inv.kind === "goods") {
      const agreed = inv.way === "in" ? load.agreed.buy : load.agreed.sell, kg = weightOf(load, known.payBy), on = l.qty === null ? null : l.unit === "kg" ? l.qty / 1000 : l.unit === "t" ? l.qty : null;
      if (kg !== null && on !== null && Math.abs(on - kg) > allowed(slack, kg)) add("weight", "stop", { line, loadId: load.id, is: on, was: kg, more: times(on - kg, agreed ?? (l.price === null ? 0 : l.unit === "kg" ? l.price * 1000 : l.price)) });
      if (agreed === null) add("noPrice", "look", { line, loadId: load.id });
      else if (l.price !== null && on !== null && (l.unit === "kg" ? l.price * 1000 : l.price) !== agreed) add("price", "stop", { line, loadId: load.id, is: l.unit === "kg" ? l.price * 1000 : l.price, was: agreed, more: l.net - times(on, agreed) });
      else if (l.price === null && kg !== null && Math.abs(l.net - times(kg, agreed)) > 2) add("price", "stop", { line, loadId: load.id, was: agreed, more: l.net - times(kg, agreed) });
    } else if (inv.kind === "transport") {
      if (load.agreed.haul === null) add("noPrice", "look", { line, loadId: load.id });
      else if (Math.abs(l.net - Math.round(load.agreed.haul / 100)) > 2) add("haul", "stop", { line, loadId: load.id, is: l.net, was: Math.round(load.agreed.haul / 100), more: l.net - Math.round(load.agreed.haul / 100) });
    }
  });
  if (inv.kind !== "other" && inv.lines.length > found) add("noLoad", found ? "look" : "stop", { is: inv.lines.length - found });
  return out;
}
/** How much more, or less, the invoice asks than the loads and prices say. */
export const difference = (f: Finding[]) => f.reduce((n, x) => n + (x.more ?? 0), 0);
