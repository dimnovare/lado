// Double entries for the bookkeeper. They are not typed: every entry follows from an invoice, from a row of the bank or from an entry somebody wrote by hand.

import type { InvoiceData, Line, Way } from "./invoice";
import { ownVat, parts } from "./vat";

export type AccountKind = "asset" | "debt" | "own" | "income" | "cost";
export type Account = { code: string; kind: AccountKind; en: string; ru: string; et: string };
const a = (code: string, kind: AccountKind, en: string, ru: string, et: string): Account => ({ code, kind, en, ru, et });
/** A short chart of accounts. A company can add its own. */
export const CHART: Account[] = [
  a("1010", "asset", "Cash", "Касса", "Kassa"), a("1020", "asset", "Bank", "Банк", "Pangakonto"),
  a("1200", "asset", "Customers owe us", "Нам должны покупатели", "Nõuded ostjate vastu"), a("1290", "asset", "Paid ahead to suppliers", "Предоплата поставщикам", "Ettemaksed hankijatele"), a("1510", "asset", "VAT to get back", "НДС к возмещению", "Sisendkäibemaks"),
  a("1600", "asset", "Goods in stock", "Товар на складе", "Kaubavaru"), a("1800", "asset", "Machines and equipment", "Машины и оборудование", "Masinad ja seadmed"), a("1890", "asset", "Wear of machines", "Износ машин", "Põhivara kulum"),
  a("2010", "debt", "We owe suppliers", "Мы должны поставщикам", "Võlad hankijatele"), a("2090", "debt", "Customers paid ahead", "Предоплата покупателей", "Ostjate ettemaksed"), a("2310", "debt", "VAT to pay", "НДС к уплате", "Käibemaks"), a("2320", "debt", "Other taxes", "Другие налоги", "Muud maksuvõlad"),
  a("2400", "debt", "Wages to pay", "Зарплата к выплате", "Võlad töövõtjatele"), a("2500", "debt", "Loans", "Кредиты", "Laenud"),
  a("2900", "own", "Share capital", "Уставный капитал", "Osakapital"), a("2950", "own", "Profit of earlier years", "Прибыль прошлых лет", "Eelmiste perioodide kasum"),
  a("3010", "income", "Sales at home", "Продажи внутри страны", "Müük Eestis"), a("3020", "income", "Sales to the EU", "Продажи в ЕС", "Müük EL-i"), a("3030", "income", "Sales outside the EU", "Продажи вне ЕС", "Eksport"), a("3090", "income", "Other income", "Другие доходы", "Muud tulud"),
  a("4010", "cost", "Bought materials", "Купленное сырьё", "Ostetud kaup"), a("4020", "cost", "Transport", "Транспорт", "Veokulud"), a("5010", "cost", "Services and office", "Услуги и офис", "Tegevuskulud"), a("5020", "cost", "Rent", "Аренда", "Rent"), a("5030", "cost", "Fuel and vehicles", "Топливо и машины", "Sõidukikulud"),
  a("5100", "cost", "Wages", "Зарплата", "Palgakulu"), a("5200", "cost", "Taxes on wages", "Налоги на зарплату", "Tööjõumaksud"), a("5300", "cost", "Wear of machines, cost", "Амортизация", "Kulum"), a("5800", "cost", "Bank fees", "Комиссии банка", "Pangateenused"), a("5900", "cost", "Interest", "Проценты", "Intressikulu"), a("5990", "cost", "Rounding", "Округление", "Ümardused"),
];
const ALL = { customers: "1200", suppliers: "2010", bank: "1020", vatBack: "1510", vatPay: "2310", rounding: "5990", ahead: "1290", aheadIn: "2090" };

export type Move = { account: string; debit: number; credit: number };
export type Entry = { key: string; date: string; text: string; moves: Move[]; from: { kind: "invoice" | "bank" | "hand"; id: number } };
/** Which account a line goes to when nobody has said so. */
export function accountFor(way: Way, kind: InvoiceData["kind"], line: Pick<Line, "account" | "tax">, usual: string | null = null): string {
  if (line.account) return line.account;
  if (way === "in") return kind === "goods" ? "4010" : kind === "transport" ? "4020" : (usual ?? "5010");
  return line.tax === "eu" ? "3020" : line.tax === "export" ? "3030" : "3010";
}
/** Adds up moves of one account, turns minus into the other side, leaves out nothing-moves. */
function tidy(list: [account: string, amount: number][]): Move[] {
  const by = new Map<string, number>();
  for (const [acc, x] of list) by.set(acc, (by.get(acc) ?? 0) + x);
  return [...by].filter(([, x]) => x !== 0).map(([account, x]) => (x > 0 ? { account, debit: x, credit: 0 } : { account, debit: 0, credit: -x })).sort((x, y) => Number(y.debit > 0) - Number(x.debit > 0));
}

/** Entries as rows for another accounting program, with the account numbers it knows. */
export const programRows = (entries: Entry[], chart: Account[], theirs: Record<string, string>, lang: "en" | "ru" | "et") => {
  const name = new Map(chart.map((c) => [c.code, c[lang]]));
  return entries.flatMap((e) => e.moves.map((m) => ({ key: e.key, date: e.date, text: e.text, account: theirs[m.account] || m.account, name: name.get(m.account) ?? null, debit: m.debit, credit: m.credit })));
};

export type InvoiceForBooks = InvoiceData & { id: number; usual?: string | null };
/** Debit is plus, credit is minus. What the sums on the paper lose in rounding goes to its own account, so an entry always balances. */
export function entryOfInvoice(i: InvoiceForBooks, country: string): Entry {
  const sign = i.way === "in" ? 1 : -1, list: [string, number][] = i.lines.map((l) => [accountFor(i.way, i.kind, l, i.usual), sign * l.net]);
  const vat = parts(i).reduce((n, p) => n + p.vat, 0), net = i.lines.reduce((n, l) => n + l.net, 0), total = i.total ?? net + vat;
  if (vat) list.push([i.way === "in" ? ALL.vatBack : ALL.vatPay, sign * vat]);
  if (i.way === "in") { const own = i.lines.reduce((n, l) => n + ownVat(l, country, i.date ?? ""), 0); if (own) list.push([ALL.vatBack, own], [ALL.vatPay, -own]); }
  const rest = total - net - vat;
  if (rest) list.push([ALL.rounding, sign * rest]);
  list.push([i.way === "in" ? ALL.suppliers : ALL.customers, -sign * total]);
  return { key: `I${i.id}`, date: i.date ?? "", text: `${i.party ?? ""} ${i.number ?? ""}`.trim(), moves: tidy(list), from: { kind: "invoice", id: i.id } };
}
/** amount: plus is money that came in. pays: which invoices it was for. What is left goes to the account somebody chose, or waits as paid ahead. */
export type RowForBooks = { id: number; date: string; amount: number; party: string | null; text: string; account: string | null; pays: { way: Way; amount: number }[] };
export function entryOfRow(r: RowForBooks): Entry {
  const list: [string, number][] = [[ALL.bank, r.amount]];
  let left = r.amount;
  for (const p of r.pays) { const x = p.way === "out" ? p.amount : -p.amount; list.push([p.way === "out" ? ALL.customers : ALL.suppliers, -x]); left -= x; }
  if (left) list.push([r.account ?? (left > 0 ? ALL.aheadIn : ALL.ahead), -left]);
  return { key: `B${r.id}`, date: r.date, text: [r.party, r.text].filter(Boolean).join(", "), moves: tidy(list), from: { kind: "bank", id: r.id } };
}
export const balanced = (moves: Move[]) => moves.length > 1 && moves.every((m) => (m.debit === 0) !== (m.credit === 0) && m.debit >= 0 && m.credit >= 0) && moves.reduce((n, m) => n + m.debit - m.credit, 0) === 0;

export type Balance = { account: string; before: number; debit: number; credit: number; after: number };
/** What stood on every account before the month, what moved, and what stands there after it. Months are 2027-01. */
export function balance(entries: Entry[], from: string, to: string): Balance[] {
  const by = new Map<string, Balance>();
  for (const e of entries) {
    const m = e.date.slice(0, 7);
    if (m > to) continue;
    for (const x of e.moves) { const b = by.get(x.account) ?? { account: x.account, before: 0, debit: 0, credit: 0, after: 0 }; if (m < from) b.before += x.debit - x.credit; else { b.debit += x.debit; b.credit += x.credit; } b.after = b.before + b.debit - b.credit; by.set(x.account, b); }
  }
  return [...by.values()].filter((b) => b.before || b.debit || b.credit).sort((x, y) => x.account.localeCompare(y.account));
}
/** Income less costs in the months. */
export const profit = (list: Balance[], chart: Account[]) => { const kind = new Map(chart.map((x) => [x.code, x.kind])); return -list.filter((b) => kind.get(b.account) === "income" || kind.get(b.account) === "cost").reduce((n, b) => n + b.debit - b.credit, 0); };

/** What stands between a month and its closing. */
export type Before = { key: "invoices" | "rows" | "loads" | "last"; n: number };
export const mayClose = (before: Before[]) => !before.some((b) => b.n > 0 && b.key !== "loads");
