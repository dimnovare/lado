import type { Metadata } from "next";
import Link from "next/link";
import { book, room } from "@/app/ask";
import { openBooks } from "@/app/money-actions";
import { session } from "@/app/session";
import { balance, mayClose, profit } from "@/core/books";
import { sayMoney } from "@/core/money";
import { boxes, BOXES, monthOf, named, vatSums } from "@/core/vat";
import { db } from "@/db";
import { before, chartOf, entries, listHand, listLog, listRows, monthAfter } from "@/db/money";
import { CloseMonth, DropEntry, HandEntry, NewAccount, Theirs } from "@/ui/books-panel";
import { Icon } from "@/ui/icons";
import { Pills } from "@/ui/money-bits";
import { More } from "@/ui/more";
import { day, monthName } from "@/ui/money-words";
import { today } from "@/ui/picks";

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await session()).t.books.title });
const PAGE = 100;

export default async function Page({ searchParams }: PageProps<"/money/books">) {
  const { t, lang, company, prefs } = await room("books", "money"), [b, base, q] = await Promise.all([book(), db(), searchParams]), x = t.books;
  const [rows, all, chart, hand, log] = await Promise.all([listRows(base, company.id, b), entries(base, company.id, b), chartOf(base, company.id), listHand(base, company.id), listLog(base, company.id, 40)]);
  const now = today().slice(0, 7), first = all.map((e) => e.date.slice(0, 7)).filter(Boolean).sort()[0] ?? now, open = prefs.closedTo ? monthAfter(prefs.closedTo) : first, months: string[] = [];
  for (let m = first > now ? now : first; m <= now && months.length < 120; m = monthAfter(m)) months.push(m);
  const month = months.find((m) => m === q.month) ?? (open < now ? open : now), closed = !!prefs.closedTo && month <= prefs.closedTo, need = before(b, rows, month, first).filter((n) => n.n > 0);
  const list = all.filter((e) => e.date.startsWith(month)).sort((a, c) => a.date.localeCompare(c.date)), sums = balance(all, month, month), kinds = new Map(chart.map((a) => [a.code, a])), won = profit(sums, chart), side = (k: "income" | "cost") => Math.abs(sums.filter((s) => kinds.get(s.account)?.kind === k).reduce((n, s) => n + s.debit - s.credit, 0));
  const taxed = b.invoices.filter((i) => i.step === "yes" && monthOf(i) === month), ee = company.country === "EE", old = ee && month < "2027-04", box = boxes(taxed, company.country), vat = vatSums(taxed, company.country), money = (v: number) => sayMoney(v, lang), most = Math.min(Math.max(Number(q.most) || PAGE, PAGE), 5000);
  const dueDay = `20.${monthAfter(month).split("-").reverse().join(".")}`, accounts = chart.map((a) => ({ value: a.code, name: `${a.code} ${a[lang]}` })), to = { invoices: "/money?show=wait", rows: "/money/bank", loads: "/money/out", last: `/money/books?month=${open}` } as const;
  return (
    <div className="max-w-[980px]">
      <h1>{x.title}</h1><p className="lead">{x.lead}</p>
      <div className="mt-6"><Pills label={x.month} on={month} items={[...months].reverse().slice(0, 14).map((m) => ({ key: m, name: monthName(m, lang), href: `/money/books?month=${m}` }))} /></div>

      <section className="mt-8 grid gap-6 md:grid-cols-2">
        <div className="sheet px-6 py-5"><h2>{x.result}</h2><p className={`mt-2 text-[34px] leading-tight font-bold ${won < 0 ? "text-bad-ink" : ""}`}>{money(won)}</p><dl className="sums mt-3"><div><dt>{x.income}</dt><dd className="money">{money(side("income"))}</dd></div><div><dt>{x.costs}</dt><dd className="money">{money(side("cost"))}</dd></div></dl></div>
        <div className="sheet px-6 py-5"><div className="flex items-center justify-between gap-4"><h2>{closed ? x.closed : x.before}</h2>{closed && month === prefs.closedTo && <More lang={lang} items={[{ icon: "repeat", text: x.open, sure: x.openSure, go: openBooks }]} />}</div>
          {!closed && <>
            {need.length ? <ul className="mt-3 grid gap-1">{need.map((n) => <li key={n.key} className="flex flex-wrap items-center justify-between gap-x-4"><span className={n.key === "loads" ? "soft" : "font-semibold"}>{x.need[n.key](n.n)}</span><Link href={to[n.key]} className="link link-tall">{x.go}</Link></li>)}</ul> : <p className="mt-3 flex items-center gap-2 font-semibold text-ok-ink"><Icon name="tick" />{x.ready}</p>}
            {mayClose(need) && month < now && <div className="mt-4"><CloseMonth key={month} month={month} lang={lang} /></div>}
          </>}
        </div>
      </section>

      <section className="mt-10"><h2>{x.vat}</h2>
        <p className="mt-2 text-[21px]"><b>{(ee ? box["12"] - box["13"] : vat.pay) >= 0 ? x.vatPay : x.vatBack}: {money(Math.abs(ee ? box["12"] - box["13"] : vat.pay))}</b> <span className="soft">{x.vatDue(dueDay)}</span></p>
        {old ? <dl className="sums boxes mt-4">{BOXES.filter((k) => box[k] !== 0).map((k) => <div key={k}><dt><span className="soft">{x.box} {k}</span> {x.boxes[k]}</dt><dd className="money">{money(box[k])}</dd></div>)}</dl>
          : <dl className="sums mt-4">{vat.rows.map((r) => <div key={r.rate}><dt>{x.sales}, {t.money.vat} {r.rate} %</dt><dd className="money">{money(r.vat)}</dd></div>)}{vat.own > 0 && <div><dt>{t.form.taxes.reverse}, {t.form.taxes.eu}</dt><dd className="money">{money(vat.own)}</dd></div>}<div><dt>{x.buys}</dt><dd className="money">{money(-vat.back)}</dd></div></dl>}
        {old && (["out", "in"] as const).map((w) => { const n = named(taxed, w); return n.length > 0 && <details key={w} className="copy mt-3 border-t!"><summary><b className="flex-1">{x.named}: {w === "out" ? x.sales : x.buys}</b><span className="soft">{n.length}</span><Icon name="down" size={20} className="turn text-act" /></summary><ul className="copy-in">{n.map((p) => <li key={p.code ?? p.party} className="flex flex-wrap justify-between gap-x-5 py-1"><span>{p.party} <span className="soft">{p.code}</span></span><span className="money">{money(p.net)}</span></li>)}</ul></details>; })}
        <p className="soft mt-4 max-w-[75ch]">{x.vatNote} {ee ? (month >= "2027-02" ? x.vatNew : "") : x.vatLv}</p>
      </section>

      <section className="mt-10"><h2>{x.program}</h2><p className="soft mt-1 max-w-[68ch]">{x.programLead}</p>
        <p className="mt-4 flex flex-wrap items-center gap-3"><a href={`/money/books/file.xlsx?month=${month}`} download className="btn btn-quiet"><Icon name="file" size={20} />{x.file}</a><a href={`/money/books/file.csv?month=${month}`} download className="btn btn-quiet"><Icon name="file" size={20} />{x.text1}</a></p>
        <details className="copy mt-5 border-t!"><summary><b className="copy-name flex-1">{x.theirs}</b><span className="soft">{x.theirsOf(chart.filter((a) => prefs.theirs[a.code]).length, chart.length)}</span><Icon name="down" size={20} className="turn text-act" /></summary><div className="copy-in"><p className="mb-3 max-w-[68ch]">{x.theirsLead}</p><Theirs accounts={accounts} theirs={prefs.theirs} lang={lang} /></div></details>
      </section>

      <section className="mt-10"><h2 className="mb-3">{x.balance}</h2>
        {sums.length ? <div className="overflow-x-auto"><table className="grid-table"><thead><tr><th scope="col">{x.acc}</th><th scope="col">{x.start}</th><th scope="col">{x.debit}</th><th scope="col">{x.credit}</th><th scope="col">{x.end}</th></tr></thead><tbody>{sums.map((s) => <tr key={s.account}><th scope="row"><span className="soft">{s.account}</span> {kinds.get(s.account)?.[lang]}</th>{[s.before, s.debit, s.credit, s.after].map((v, n) => <td key={n}>{v ? money(v) : ""}</td>)}</tr>)}</tbody></table></div> : <p className="sheet px-5 py-5">{x.ready}</p>}
      </section>

      <section className="mt-10 [&>details:first-of-type]:border-t">
        <details className="copy"><summary><b className="copy-name flex-1">{x.all}</b><span className="soft">{list.length}</span><Icon name="down" size={20} className="turn text-act" /></summary><ul className="copy-in grid gap-4">{list.slice(0, most).map((e) => <li key={e.key}><p className="flex flex-wrap justify-between gap-x-4"><b className="min-w-0 break-words">{e.from.kind === "invoice" ? <Link href={`/money/${e.from.id}`} className="link">{e.text}</Link> : e.text}</b><span className="soft">{day(e.date)} {e.from.kind === "hand" && !closed && hand.some((h) => h.id === e.from.id) && <DropEntry id={e.from.id} lang={lang} />}</span></p><dl className="soft">{e.moves.map((m, n) => <div key={n} className="grid grid-cols-[minmax(0,1fr)_7.5em_7.5em] gap-x-3 max-sm:grid-cols-[minmax(0,1fr)_6em_6em] max-sm:text-[15px]"><dt>{m.account} {kinds.get(m.account)?.[lang]}</dt><dd className="text-right">{m.debit ? money(m.debit) : ""}</dd><dd className="text-right">{m.credit ? money(m.credit) : ""}</dd></div>)}</dl></li>)}{list.length > most && <li><Link href={`/money/books?month=${month}&most=${most + 300}`} scroll={false} className="btn btn-quiet btn-small">{t.loads.more}</Link></li>}</ul></details>
        {!closed && <details className="copy"><summary><b className="copy-name flex-1">{x.hand}</b><span className="soft">{x.handLead}</span><Icon name="down" size={20} className="turn text-act" /></summary><div className="copy-in"><HandEntry day={month === now ? today() : `${month}-28`} accounts={accounts} lang={lang} /></div></details>}
        <details className="copy"><summary><b className="copy-name flex-1">{x.own}</b><Icon name="down" size={20} className="turn text-act" /></summary><div className="copy-in"><NewAccount lang={lang} /></div></details>
        <details className="copy"><summary><b className="copy-name flex-1">{x.logTitle}</b><Icon name="down" size={20} className="turn text-act" /></summary><ul className="copy-in grid gap-1.5">{log.map((l) => <li key={l.id}><span className="soft">{day(l.createdAt.slice(0, 10))}</span> {l.who === "LADO" ? t.money.rule : l.who} {x.log[l.what] ?? l.what} {l.about}</li>)}</ul></details>
      </section>
      <p className="soft mt-6 max-w-[75ch]">{x.not}</p>
    </div>
  );
}
