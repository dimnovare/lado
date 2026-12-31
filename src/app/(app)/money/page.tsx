import type { Metadata } from "next";
import Link from "next/link";
import { book, room } from "@/app/ask";
import { session } from "@/app/session";
import { difference } from "@/core/invoice";
import { sayMoney } from "@/core/money";
import { finds, nearest } from "@/core/find";
import { leftOf, type Invoice } from "@/db/money";
import { FindBox, NothingFound } from "@/ui/find-box";
import { GiveFile } from "@/ui/give-file";
import { InvoiceRow, Pills } from "@/ui/money-bits";
import { moreOf } from "@/ui/money-words";
import { YesAll } from "@/ui/bill-panel";
import { idsOf } from "@/core/way";

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await session()).t.bills.title });
const SHOW = ["wait", "pay", "done", "no", "all"] as const, PAGE = 100;
type Show = (typeof SHOW)[number];
const goes = (i: Invoice, s: Show) => s === "all" || (s === "wait" || s === "no" ? i.step === s : i.step === "yes" && (leftOf(i) > 0) === (s === "pay"));

export default async function Page({ searchParams }: PageProps<"/money">) {
  const { t, lang, may } = await room("invoices", "approve"), [b, q] = await Promise.all([book(), searchParams]), x = t.bills;
  const all = b.invoices.filter((i) => i.way === "in"), n = (s: Show) => all.filter((i) => goes(i, s)).length;
  const find = typeof q.find === "string" ? q.find.slice(0, 100) : "", fits = finds(find), show = SHOW.find((s) => s === q.show) ?? (find ? "all" : n("wait") ? "wait" : n("pay") ? "pay" : "all");
  const list = all.filter((i) => goes(i, show) && fits(i.party, i.number)).sort((a, c) => (show === "wait" ? c.open.length - a.open.length : 0));
  const fit = all.filter((i) => i.step === "wait" && !i.open.length && i.source !== "words"), most = Math.min(Math.max(Number(q.most) || PAGE, PAGE), 5000), toPay = all.filter((i) => goes(i, "pay"));
  return (
    <>
      <div className="page-head"><div><h1>{x.title}</h1><p className="lead">{x.lead}</p></div><div className="flex flex-wrap items-center gap-x-6 gap-y-2"><Link href="/money/new" className="link link-tall">{x.type}</Link><GiveFile lang={lang} small={x.add} /></div></div>
      {all.length === 0 ? <p className="sheet mt-8 px-5 py-7"><b>{t.money.none}.</b> {x.empty}</p> : (
        <>
          <div className="list-head">
            <Pills label={x.title} on={show} items={SHOW.map((s) => ({ key: s, name: x.show[s], n: n(s), href: `/money?${new URLSearchParams({ show: s, ...(find && { find }) })}` }))} />
            <FindBox lang={lang} name={t.money.find} hint={t.money.findHint} />
          </div>
          {show === "wait" && fit.length > 1 && <div className="mb-4"><YesAll ids={fit.map((i) => i.id)} label={x.yesAll(fit.length)} /></div>}
          {show === "pay" && may("money") && toPay.length > 0 && <p className="mb-4 flex flex-wrap items-center gap-x-6 gap-y-2"><Link href="/money/bank" className="btn btn-small">{x.pay}</Link><b className="money">{sayMoney(toPay.reduce((s, i) => s + leftOf(i), 0), lang)}</b></p>}
          {list.length ? <ul data-list={idsOf(list, most)} className="rows">{list.slice(0, most).map((i) => { const more = difference(i.open); return <InvoiceRow key={i.id} i={i} lang={lang} says={more ? moreOf(more, lang, i.currency) : undefined} />; })}</ul> : find ? <NothingFound lang={lang} typed={find} near={nearest(find, all.map((i) => i.party ?? ""))} all="/money?show=all" /> : <p className="sheet mt-4 px-5 py-7">{t.money.none}</p>}
          {list.length > most && <p className="mt-5"><Link href={`/money?${new URLSearchParams({ show, ...(find && { find }), most: String(most + 200) })}`} scroll={false} className="btn btn-quiet">{t.loads.more}</Link></p>}
        </>
      )}
    </>
  );
}
