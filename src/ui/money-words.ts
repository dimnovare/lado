import { showDate } from "@/core/clean";
import { sayIban } from "@/core/iban";
import { difference, type Finding } from "@/core/invoice";
import { sayAmount, sayMoney, sayPrice } from "@/core/money";
import type { Invoice } from "@/db/money";
import { LANGS, type Lang } from "@/text";

export const day = (d: string | null | undefined) => (d ? showDate(d) : "");
export const monthName = (m: string, lang: Lang) => { const s = new Date(`${m}-01T00:00:00Z`).toLocaleDateString(lang === "ru" ? "ru-RU" : "en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).replace(/\s*г\.$/, ""); return s[0].toUpperCase() + s.slice(1); };
/** "80 € more", with the word of the language. */
export const moreOf = (cents: number, lang: Lang, currency = "EUR") => { const b = LANGS[lang].bill; return `${sayMoney(Math.abs(cents), lang, currency)} ${cents > 0 ? b.more$ : b.less$}`; };

export function sayFinding(f: Finding, lang: Lang, currency = "EUR"): string {
  const say = LANGS[lang].bill.finding[f.key], money = (v?: number) => (v === undefined ? undefined : sayMoney(v, lang, currency));
  const unit = f.key === "weight" ? (v?: number) => (v === undefined ? undefined : sayAmount(v, lang)) : f.key === "price" ? (v?: number) => (v === undefined ? undefined : `${sayPrice(v, lang)} €`) : f.key === "rate" || f.key === "noLoad" ? (v?: number) => (v === undefined ? undefined : String(v)) : money;
  return say({ is: unit(f.is), was: unit(f.was), more: f.more ? moreOf(f.more, lang, currency) : undefined, text: f.text && (f.key === "bank" || f.key === "ibanWrong") ? sayIban(f.text) : f.text });
}
/** The one sentence at the top of an invoice. */
export function headline(i: Invoice, lang: Lang): string {
  const b = LANGS[lang].bill, more = difference(i.open);
  if (i.step !== "wait") return b.said[i.step];
  if (!i.open.length) return b.fits;
  const plainly = i.open.every((f) => f.more !== undefined);
  return more > 0 && plainly ? b.more(sayMoney(more, lang, i.currency)) : more < 0 && plainly ? b.less(sayMoney(-more, lang, i.currency)) : b.look(i.open.length);
}
