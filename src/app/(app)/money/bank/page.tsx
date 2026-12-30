import type { Metadata } from "next";
import Link from "next/link";
import { book, room } from "@/app/ask";
import { rowAgain, unpay } from "@/app/money-actions";
import { session } from "@/app/session";
import { cleanIban } from "@/core/iban";
import { sayMoney } from "@/core/money";
import { db } from "@/db";
import { chartOf, leftOf, listRows, openInvoices, ownOf, payable, type Invoice, type Row } from "@/db/money";
import { PayPanel, RowAsk } from "@/ui/bank-panel";
import { GiveFile } from "@/ui/give-file";
import { More } from "@/ui/more";
import { day } from "@/ui/money-words";
import { today } from "@/ui/picks";

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await session()).t.bank.title });
const PAGE = 60, ASK = 20;

export default async function Page({ searchParams }: PageProps<"/money/bank">) {
  const { t, lang, company } = await room("invoices", "money"), [b, base, q] = await Promise.all([book(), db(), searchParams]), x = t.bank, [rows, chart] = await Promise.all([listRows(base, company.id, b), chartOf(base, company.id)]);
  const byId = new Map(b.invoices.map((i) => [i.id, i])), names = new Map(chart.map((a) => [a.code, a[lang]])), ask = rows.filter((r) => r.left > 0), done = rows.filter((r) => r.left <= 0), most = Math.min(Math.max(Number(q.most) || PAGE, PAGE), 5000);
  const pay = payable(b).sort((a, c) => (a.due ?? "9").localeCompare(c.due ?? "9")), sent = b.invoices.filter((i) => i.way === "in" && i.orderedAt && leftOf(i) > 0);
  const called = (i: Invoice) => `${i.party ?? t.money.noParty}, ${i.number ?? ""}, ${sayMoney(leftOf(i), lang)}`;
  const open = openInvoices(b), fits = (r: Row) => open.filter((i) => (i.way === "out") === r.amount > 0).map((i) => ({ value: `i${i.id}`, name: called(byId.get(i.id)!) }));
  const accounts = (r: Row) => chart.filter((a) => a.code !== "1020" && !["1200", "2010"].includes(a.code) && (a.kind !== "income" || r.amount > 0)).sort((a, c) => Number(c.kind === (r.amount > 0 ? "income" : "cost")) - Number(a.kind === (r.amount > 0 ? "income" : "cost"))).map((a) => ({ value: `a${a.code}`, name: a.code === "1290" || a.code === "2090" ? x.ahead : a[lang] }));
  const Head = ({ r }: { r: Row }) => <div className="flex flex-wrap items-baseline justify-between gap-x-5"><span className="min-w-0 flex-1 basis-[240px]"><b className="break-words">{r.party ?? r.text}</b><span className="soft small block break-words">{[day(r.date), r.party && r.text, r.reference].filter(Boolean).join(", ")}</span></span><span className={`money ${r.amount > 0 ? "text-ok-ink" : ""}`}>{r.amount > 0 && "+"}{sayMoney(r.amount, lang, r.currency)}</span></div>;
  return (
    <div className="mx-auto max-w-[900px]">
      <h1>{x.title}</h1><p className="lead">{x.lead}</p>
      <section className="mt-9"><h2 className="mb-3">{x.payTitle}</h2>
        <PayPanel lang={lang} day={today()} hasIban={!!cleanIban(ownOf(b.company).iban)} list={pay.map((i) => ({ id: i.id, party: i.party ?? "", about: [i.number, i.due && `${t.money.dueShort} ${day(i.due)}`].filter(Boolean).join(", "), left: leftOf(i), good: !!i.party && !!cleanIban(i.iban), late: i.late }))} />
        {sent.length > 0 && <details className="copy mt-5 border-t!"><summary><b className="flex-1">{x.ordered}</b><span className="soft">{sent.length}</span></summary><ul className="copy-in">{sent.map((i) => <li key={i.id} className="flex flex-wrap items-center justify-between gap-x-5"><Link href={`/money/${i.id}`} className="link">{called(i)}</Link><More lang={lang} of={i.number ?? ""} items={[{ icon: "repeat", text: x.back, go: unpay.bind(null, i.id) }]} /></li>)}</ul></details>}
      </section>
      <section className="mt-11"><h2>{x.inTitle}</h2><p className="mt-1.5 mb-4">{x.inLead}</p><GiveFile lang={lang} small={x.give} /></section>
      {ask.length > 0 && <section className="mt-9 rounded-[6px] bg-ask px-5 py-6 text-ask-ink md:px-7"><h2>{x.ask}</h2><p className="mt-1">{x.askLead(ask.length)}</p>
        <ul className="mt-4 grid gap-3">{ask.slice(0, ASK).map((r) => <li key={`${r.id}-${r.left}`} className="rounded-[4px] bg-sheet px-4 py-4 text-ink"><Head r={r} />{r.left < Math.abs(r.amount) && <p className="mt-1">{sayMoney(r.left, lang, r.currency)} {x.left}</p>}<RowAsk id={r.id} left={r.left} lang={lang} maybe={r.maybe.map((id) => ({ value: `i${id}`, name: called(byId.get(id)!) }))} open={fits(r)} accounts={accounts(r)} /></li>)}</ul></section>}
      <section className="mt-9"><h2 className="mb-3">{x.all}</h2>
        {done.length ? <ul className="rows">{done.slice(0, most).map((r) => <li key={r.id} className="px-5 py-3"><Head r={r} /><div className="flex flex-wrap items-center justify-between gap-x-5"><span className="min-w-0">{r.pays.map((p) => { const i = byId.get(p.invoiceId); return i && <Link key={p.invoiceId} href={`/money/${i.id}`} className="link link-tall mr-4">{x.matched} {i.number}</Link>; })}{r.account && <span>{names.get(r.account) ?? r.account}</span>}</span>{(!b.prefs.closedTo || r.date.slice(0, 7) > b.prefs.closedTo) && <More lang={lang} of={r.party ?? r.text ?? ""} items={[{ icon: "repeat", text: x.free, go: rowAgain.bind(null, r.id) }]} />}</div></li>)}</ul> : <p className="sheet px-5 py-5">{rows.length ? x.waits : x.noRows}</p>}
        {done.length > most && <p className="mt-5"><Link href={`/money/bank?most=${most + 200}`} scroll={false} className="btn btn-quiet">{t.loads.more}</Link></p>}
      </section>
    </div>
  );
}
