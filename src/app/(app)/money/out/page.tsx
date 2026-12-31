import type { Metadata } from "next";
import Link from "next/link";
import { book, room } from "@/app/ask";
import { session } from "@/app/session";
import { partyKey } from "@/core/cards";
import { showDate } from "@/core/clean";
import { weightOf } from "@/core/invoice";
import { sayAmount, sayMoney } from "@/core/money";
import { finds, nearest } from "@/core/find";
import { leftOf, ownOf, toInvoice, type MoneyBook } from "@/db/money";
import { FindBox, NothingFound } from "@/ui/find-box";
import { InvoiceRow, Pills } from "@/ui/money-bits";
import { BuyerLoads, PriceLoads } from "@/ui/sale-panel";
import { idsOf } from "@/core/way";

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await session()).t.sales.title });
const PAGE = 100;

export default async function Page({ searchParams }: PageProps<"/money/out">) {
  const { t, lang } = await room("invoices", "money"), [b, q] = await Promise.all([book(), searchParams]), x = t.sales, own = ownOf(b.company);
  const all = b.invoices.filter((i) => i.way === "out"), late = all.filter((i) => i.late), left = all.filter((i) => leftOf(i) > 0), find = typeof q.find === "string" ? q.find.slice(0, 100) : "", fits = finds(find);
  const show = q.show === "late" && late.length ? "late" : q.show === "left" ? "left" : "all", list = { all, late, left }[show].filter((i) => fits(i.party, i.number)), most = Math.min(Math.max(Number(q.most) || PAGE, PAGE), 5000);
  const name = (l: MoneyBook["loads"][number]) => [l.ref, l.date && showDate(l.date), l.material, `${sayAmount(weightOf(l, b.prefs.payBy) ?? 0, lang)} t`, l.truck].filter(Boolean).join(", ");
  const groups = toInvoice(b, null), bare = noPrice(b), bareN = bare.reduce((n, g) => n + g.loads.length, 0);
  return (
    <>
      <h1>{x.title}</h1><p className="lead">{x.lead}</p>
      {!own.code || !own.iban ? <p className="ask-note mt-6 flex flex-wrap items-center justify-between gap-3"><span>{x.own}</span><Link href="/money/own" className="btn btn-small">{x.ownGo}</Link></p> : null}
      <section className="mt-8"><h2>{x.ready}</h2>
        {groups.length ? <div className="mt-3 [&>details:first-child]:border-t">{groups.map((g) => <BuyerLoads key={`${g.key}${g.loads.length}`} buyer={g.buyer} lang={lang} loads={g.loads.map((l) => ({ id: l.id, name: name(l), kg: weightOf(l, b.prefs.payBy)!, sell: l.agreed.sell! }))} />)}</div> : <p className="sheet mt-3 px-5 py-5">{x.nothing}</p>}
        <p className="mt-2 flex flex-wrap gap-x-6"><span className="soft py-2">{x.numbered}</span><Link href="/money/out/new" className="link link-tall">{x.other}</Link></p>
      </section>
      {bareN > 0 && <section className="mt-8"><h2>{x.noPrice(bareN)}</h2><div className="mt-3 [&>details:first-child]:border-t">{bare.slice(0, 50).map((g) => <PriceLoads key={`${g.key}${g.loads.length}`} buyer={g.buyer} lang={lang} loads={g.loads.slice(0, 200).map((l) => ({ id: l.id, name: name(l) }))} />)}</div></section>}
      {all.length > 0 && <section className="mt-10"><h2 className="mb-3">{x.written}</h2>
        <div className="list-head mt-0!"><Pills label={x.written} on={show} items={[{ key: "all", name: t.bills.show.all, n: all.length, href: "/money/out" }, { key: "left", name: x.left, n: left.length, href: "/money/out?show=left" }, ...(late.length ? [{ key: "late", name: t.money.late, n: late.length, href: "/money/out?show=late" }] : [])]} /><FindBox lang={lang} name={t.money.find} hint={t.money.findHint} /></div>
        {show !== "all" && <p className="mb-4">{x.left}: <b className="money">{sayMoney(list.reduce((n, i) => n + leftOf(i), 0), lang)}</b></p>}
        {list.length || !find ? <ul data-list={idsOf(list, most)} className="rows">{list.slice(0, most).map((i) => <InvoiceRow key={i.id} i={i} lang={lang} />)}</ul> : <NothingFound lang={lang} typed={find} near={nearest(find, all.map((i) => i.party ?? ""))} all="/money/out" />}
        {list.length > most && <p className="mt-5"><Link href={`/money/out?${new URLSearchParams({ show, ...(find && { find }), most: String(most + 200) })}`} scroll={false} className="btn btn-quiet">{t.loads.more}</Link></p>}
      </section>}
    </>
  );
}
/** Loads that go to a buyer and have no selling price, by buyer. */
function noPrice(b: MoneyBook) {
  const us = partyKey(b.company.name), done = new Set(b.invoices.filter((i) => i.way === "out").flatMap((i) => i.lines.map((l) => l.loadId))), by = new Map<string, { key: string; buyer: string; loads: MoneyBook["loads"] }>();
  for (const l of b.loads) { if (!l.receiver || !l.kg || l.agreed.sell !== null || done.has(l.id) || partyKey(l.receiver) === us) continue; const key = partyKey(l.receiver), g = by.get(key) ?? { key, buyer: l.receiver, loads: [] }; g.loads.push(l); by.set(key, g); }
  return [...by.values()].sort((a, c) => c.loads.length - a.loads.length);
}
