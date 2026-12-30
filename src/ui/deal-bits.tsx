import type { Deal } from "@/db/money";
import { FULL, type DealPrices } from "@/core/board";
import { showCode } from "@/core/clean";
import { fileAmount, filePrice, sayAmount } from "@/core/money";
import type { DealKey } from "@/db/deals";
import { dealOf } from "@/db/money";
import { known, type Load } from "@/db/work";
import { LANGS, type Lang } from "@/text";
import type { DealTyped } from "./deal-form";
import { Icon } from "./icons";

export const DealTag = ({ d, lang }: { d: Deal; lang: Lang }) => <span className={`tag ${{ wait: "tag-wait", yes: "tag-ok", done: "tag-off", no: "tag-off" }[d.step]}`}>{d.step === "yes" && <Icon name="tick" size={17} />}{LANGS[lang].deals.steps[d.step]}</span>;
/** How much of a deal has left, how much is only planned, and how many full trucks are still to go. */
export function progress(d: Deal, all: Load[], deals: Deal[]) {
  const mine = all.filter((l) => dealOf(l, deals)?.id === d.id), gone = mine.filter((l) => !l.planned), kg = gone.reduce((n, l) => n + (l.kg ?? 0), 0), planned = mine.length - gone.length, rest = d.kg === null ? null : Math.max(0, d.kg - kg);
  return { mine, gone, kg, planned, rest, trucks: rest === null ? 0 : Math.max(0, Math.ceil(rest / FULL) - planned) };
}
export function DealBar({ d, kg, lang }: { d: Deal; kg: number; lang: Lang }) {
  const x = LANGS[lang].deals;
  return d.kg === null ? <span>{sayAmount(kg, lang)} t</span> : <span className="block"><span className="block font-semibold">{x.of(sayAmount(kg, lang), sayAmount(d.kg, lang))}</span><span className="bar mt-1.5 block" aria-hidden><i style={{ width: `${Math.min(100, (kg * 100) / d.kg)}%` }} /></span></span>;
}
export const pricesOf = (d: Deal): DealPrices => ({ buy: d.buy, sell: d.sell, haul: d.haul });
export const typedDeal = (d: Deal | null, copy = false): DealTyped => {
  const s = (v: string | null | undefined) => v ?? "", p = (v: number | null | undefined) => (v === null || v === undefined ? "" : filePrice(v));
  return { ref: copy ? "" : s(d?.ref), material: s(d?.material), wasteCode: d?.wasteCode ? showCode(d.wasteCode) : "", kg: d?.kg ? fileAmount(d.kg) : "", until: copy ? "" : s(d?.until), seller: s(d?.seller), fromPlace: s(d?.fromPlace), fromCountry: s(d?.fromCountry), buyer: s(d?.buyer), toPlace: s(d?.toPlace), toCountry: s(d?.toCountry), buy: p(d?.buy), sell: p(d?.sell), haul: p(d?.haul) };
};
export const knownFor = (all: Load[]): Partial<Record<DealKey, string[]>> => ({ seller: known(all, "sender"), buyer: known(all, "receiver"), fromPlace: known(all, "fromPlace"), toPlace: known(all, "toPlace"), material: known(all, "material"), wasteCode: known(all, "wasteCode").map(showCode) });
