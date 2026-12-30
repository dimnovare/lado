"use client";

import Link from "next/link";
import { priceLoads } from "@/app/money-actions";
import { leftOfLoad } from "@/core/board";
import { cleanPrice, filePrice, sayMoney, sayPrice } from "@/core/money";
import { LANGS, type Lang } from "@/text";
import { SaysSaved, useSelfSave } from "./self-save";

const KEYS = ["buy", "sell", "haul"] as const;
type Prices = Record<(typeof KEYS)[number], number | null>;
/** Prices of one load. They stand above the prices of its deal. */
export function LoadPrices({ id, own, deal, kg, lang }: { id: number; own: Prices; deal: (Prices & { id: number; ref: string }) | null; kg: number | null; lang: Lang }) {
  const x = LANGS[lang].deals, typed = (p: number | null) => (p === null ? "" : filePrice(p)), first = { buy: typed(own.buy), sell: typed(own.sell), haul: typed(own.haul) };
  const { v, set, bad, says, keep, form } = useSelfSave(first, (some) => priceLoads([id], some));
  const now = Object.fromEntries(KEYS.map((k) => [k, v[k].trim() ? cleanPrice(v[k]) : (deal?.[k] ?? null)])) as Prices, left = leftOfLoad(now, kg);
  return (
    <section className="mt-12 max-w-[820px]"><h2>{x.prices}</h2><p className="soft mt-2 mb-4">{deal ? <><Link href={`/deals/${deal.id}`} className="link">{x.ofDeal(deal.ref)}</Link>. {x.pricesLead}</> : x.noDeal}</p>
      <form {...form}>
        <div className="note">{KEYS.map((k) => <div key={k} className={`cell cell-4 ${bad.includes(k) ? "is-bad" : ""}`}><label htmlFor={`lp-${k}`}>{x.f[k]}</label><input id={`lp-${k}`} inputMode="decimal" value={v[k]} placeholder={deal && deal[k] !== null ? sayPrice(deal[k], lang) : ""} onChange={(e) => set({ [k]: e.target.value })} />{bad.includes(k) && <p className="cell-says" role="alert">{x.bad}</p>}</div>)}</div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-1"><SaysSaved says={says} keep={keep} lang={lang} className="" />{left !== null && <span>{x.loadLeft}: <b className={left < 0 ? "text-bad-ink" : ""}>{sayMoney(left, lang)}</b></span>}</div>
      </form>
    </section>
  );
}
