import type { Metadata } from "next";
import Link from "next/link";
import { book, room } from "@/app/ask";
import { session } from "@/app/session";
import { difference } from "@/core/invoice";
import { sayMoney } from "@/core/money";
import { plain } from "@/core/places";
import { leftOf, type Invoice } from "@/db/money";
import { db } from "@/db";
import { listBin } from "@/db/bin";
import { BinLink } from "@/ui/bin-button";
import { GiveFile } from "@/ui/give-file";
import { InvoiceRow, Pills, Search } from "@/ui/money-bits";
import { moreOf } from "@/ui/money-words";
import { YesAll } from "@/ui/bill-panel";

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await session()).t.bills.title });
const SHOW = ["wait", "pay", "done", "no", "all"] as const, PAGE = 100;
type Show = (typeof SHOW)[number];
const goes = (i: Invoice, s: Show) => s === "all" || (s === "wait" || s === "no" ? i.step === s : i.step === "yes" && (leftOf(i) > 0) === (s === "pay"));

export default async function Page({ searchParams }: PageProps<"/money">) {
  const { t, lang, may, company } = await room("invoices", "approve"), binned = (await listBin(await db(), company.id, ["invoice"])).length, [b, q] = await Promise.all([book(), searchParams]), x = t.bills;
  const all = b.invoices.filter((i) => i.way === "in"), n = (s: Show) => all.filter((i) => goes(i, s)).length;
  const show = SHOW.find((s) => s === q.show) ?? (n("wait") ? "wait" : n("pay") ? "pay" : "all"), find = typeof q.find === "string" ? q.find : "", words = plain(find).split(" ").filter(Boolean);
  const list = all.filter((i) => goes(i, words.length && !q.show ? "all" : show) && words.every((w) => plain(`${i.party} ${i.number}`).includes(w))).sort((a, c) => (show === "wait" ? c.open.length - a.open.length : 0));
  const fit = all.filter((i) => i.step === "wait" && !i.open.length && i.source !== "words"), most = Math.min(Math.max(Number(q.most) || PAGE, PAGE), 5000), toPay = all.filter((i) => goes(i, "pay"));
  return (
    <div className="mx-auto max-w-[980px]">
      <h1>{x.title}</h1><p className="lead">{x.lead}</p>
      <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3"><GiveFile lang={lang} small={x.add} /><Link href="/money/new" className="link link-tall">{x.type}</Link></div>
      {all.length === 0 ? <p className="sheet mt-8 px-5 py-7"><b>{t.money.none}.</b> {x.empty}</p> : (
        <>
          <div className="mt-8 flex flex-wrap items-end justify-between gap-4">
            <Pills label={x.title} on={show} items={SHOW.map((s) => ({ key: s, name: x.show[s], n: n(s), href: `/money?show=${s}` }))} />
            <Search action="/money" hint={t.money.find} value={find} keep={{ show: words.length ? show : "all" }} />
          </div>
          {show === "wait" && fit.length > 1 && <div className="mt-4"><YesAll ids={fit.map((i) => i.id)} label={x.yesAll(fit.length)} /></div>}
          {show === "pay" && may("money") && toPay.length > 0 && <p className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2"><Link href="/money/bank" className="btn btn-small">{x.pay}</Link><b className="money">{sayMoney(toPay.reduce((s, i) => s + leftOf(i), 0), lang)}</b></p>}
          {list.length ? <ul className="rows mt-4">{list.slice(0, most).map((i) => { const more = difference(i.open); return <InvoiceRow key={i.id} i={i} lang={lang} says={more ? moreOf(more, lang, i.currency) : undefined} />; })}</ul> : <p className="sheet mt-4 px-5 py-7">{t.money.none}</p>}
          {list.length > most && <p className="mt-5"><Link href={`/money?${new URLSearchParams({ show, ...(find && { find }), most: String(most + 200) })}`} scroll={false} className="btn btn-quiet">{t.loads.more}</Link></p>}
        </>
      )}
      <BinLink n={binned} lang={lang} />
    </div>
  );
}
