import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { book, number, room } from "@/app/ask";
import { editInvoice, takeBack } from "@/app/money-actions";
import { paperOf, session } from "@/app/session";
import { partyKey } from "@/core/cards";
import { lacksForE } from "@/core/einvoice";
import { HOLES, type Line } from "@/core/invoice";
import { hold, toTyped } from "@/core/invoice-form";
import { sayAmount, sayMoney, sayPrice } from "@/core/money";
import { usualRate } from "@/core/vat";
import { slackFor } from "@/core/slack";
import { db } from "@/db";
import { leftOf, listLog, ownOf, tag, type Invoice, type MoneyBook } from "@/db/money";
import { parties } from "@/db/schema";
import { BillPanel } from "@/ui/bill-panel";
import { Icon } from "@/ui/icons";
import { InvoiceForm } from "@/ui/invoice-form";
import { InvoiceTag } from "@/ui/money-bits";
import { More } from "@/ui/more";
import { day, headline, sayFinding } from "@/ui/money-words";
import { PaperFile } from "@/ui/paper-file";
import { accountPicks, loadPicks, partyNames, today } from "@/ui/picks";
import { isPaperLang, PAPER_LANGS, SalePaper } from "@/ui/sale-paper";
import { Print } from "@/ui/sale-panel";
import { Trail } from "@/ui/trail";

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await session()).t.money.title });

export default async function Page({ params, searchParams }: PageProps<"/money/[id]">) {
  const s = await room("invoices", "approve"), [b, { id }, q] = await Promise.all([book(), params, searchParams]), i = b.invoices.find((x) => x.id === number(id));
  if (!i) notFound();
  const [card] = i.party ? await (await db()).select().from(parties).where(and(eq(parties.companyId, s.company.id), eq(parties.key, partyKey(i.party)))) : [];
  if (i.way === "out") { if (!s.may("money")) redirect("/no-right"); return <Sale i={i} b={b} s={s} email={card?.email ?? null} inLang={q.in} />; }

  const { t, lang } = s, x = t.bill, m = t.money, base = await db(), paper = i.paperId ? await paperOf(i.paperId) : null, byId = new Map(b.loads.map((l) => [l.id, l]));
  const stops = i.open.map((f) => ({ tag: tag(f), words: sayFinding(f, lang, i.currency), canAccept: !HOLES.includes(f.key) })), looks = i.findings.filter((f) => !i.open.includes(f)).map((f) => sayFinding(f, lang, i.currency));
  const mail = mailto(card?.email, x.mail.subject(i.number ?? ""), [x.mail.open, "", x.mail.about(i.number ?? ""), ...stops.map((a) => `- ${a.words}`), "", x.mail.close, "", s.company.name]);
  const log = (await listLog(base, s.company.id, 2000)).filter((l) => l.about.includes(i.number ?? `${i.id}`) && l.about.startsWith(i.party ?? "")), paid = i.paid > 0, wait = i.step === "wait";
  const text = <>
    <h1 className={wait && i.open.length ? "ask-line" : ""}>{headline(i, lang)}</h1>
    <p className="lead mt-3!">{i.party ?? m.noParty}, {i.number ?? m.noNumber}</p>
    <p className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2"><b className="text-[25px]">{i.total === null ? "" : sayMoney(i.total, lang, i.currency)}</b><InvoiceTag i={i} lang={lang} /></p>
    {i.source === "words" && wait && <p role="note" className="ask-note mt-4">{x.fromWords}</p>}
    <BillPanel key={`${i.step}${i.accepted.length}`} id={i.id} name={[i.party, i.number].filter(Boolean).join(", ") || m.noNumber} lang={lang} step={i.step} asks={stops} looks={looks} mail={mail} noteText={i.step === "no" ? i.note : null} canDrop={i.step !== "yes" && !paid} open="#edit" />
    <section className="mt-9"><h2>{x.lines}</h2><Compare i={i} b={b} byId={byId} t={t} lang={lang} /></section>
    <dl className="sums mt-6">{([["net", i.net], ["vat", i.vat], ["total", i.total]] as const).map(([k, v]) => <div key={k}><dt>{m[k]}</dt><dd className="money">{v === null ? "" : sayMoney(v, lang, i.currency)}</dd></div>)}{paid && <div><dt>{m.paid}</dt><dd className="money">{sayMoney(i.paid, lang, i.currency)}</dd></div>}</dl>
    <dl className="soft mt-5 grid grid-cols-[auto_1fr] gap-x-5 gap-y-1">{([[m.date, day(i.date)], [m.due, day(i.due)], [t.form.iban, i.iban], [t.form.reference, i.reference], [t.form.code, i.code], [t.form.vatNo, i.vatNo], [m.by, i.saidBy === "LADO" ? m.rule : i.saidBy]] as const).filter(([, v]) => v).map(([k, v]) => <div key={k} className="contents"><dt>{k}</dt><dd className="min-w-0 break-words text-ink">{v}</dd></div>)}</dl>
    {i.source === "file" && <p className="soft mt-4">{x.sourceFile}</p>}
  </>;
  return (
    <>
      <Trail lang={lang} path={[[t.menu.money, "/money"], [t.money.tabs.in, "/money"]]} here={[i.party, i.number].filter(Boolean).join(", ") || m.noNumber} />
      {paper ? <div className="paper-beside"><div className="min-w-0">{text}</div><PaperFile paper={paper} lang={lang} /></div> : text}
      <details id="edit" className="copy mt-10 border-t!" open={wait && i.open.some((f) => HOLES.includes(f.key))}><summary><b className="copy-name flex-1">{x.edit}</b><Icon name="down" size={20} className="turn text-act" /></summary>
        <div className="copy-in"><InvoiceForm way="in" lang={lang} start={toTyped(i)} rate={usualRate(s.company.country, i.date ?? today())} loads={loadPicks(b, i.lines.map((l) => l.loadId))} accounts={await accountPicks(lang)} parties={partyNames(b, "in")} save={editInvoice.bind(null, i.id)} done={`/money/${i.id}`} /></div></details>
      {log.length > 0 && <History log={log} t={t} lang={lang} />}
    </>
  );
}

type S = Awaited<ReturnType<typeof room>>;
const mailto = (to: string | null | undefined, subject: string, lines: string[]) => `mailto:${to && /^[^\s?&]+@[^\s?&]+$/.test(to) ? to : ""}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(lines.join("\r\n"))}`;
const History = ({ log, t }: { log: Awaited<ReturnType<typeof listLog>>; t: S["t"]; lang: S["lang"] }) => (
  <details className="copy"><summary><b className="copy-name flex-1">{t.bill.history}</b><Icon name="down" size={20} className="turn text-act" /></summary><ul className="copy-in grid gap-1.5">{log.map((l) => <li key={l.id}><span className="soft">{day(l.createdAt.slice(0, 10))}</span> {l.who} {t.books.log[l.what] ?? l.what}</li>)}</ul></details>
);

function Compare({ i, b, byId, t, lang }: { i: Invoice; b: MoneyBook; byId: Map<number, MoneyBook["loads"][number]>; t: S["t"]; lang: S["lang"] }) {
  const x = t.bill, say = { weight: (v: number) => sayAmount(v, lang), price: (v: number) => sayPrice(v, lang), sum: (v: number) => sayMoney(v, lang, i.currency) };
  if (!i.lines.length) return <p className="soft mt-3">{x.noLoad}</p>;
  return (
    <div className="mt-3 grid gap-4">{i.lines.map((l: Line, n) => {
      const load = l.loadId ? byId.get(l.loadId) : undefined;
      return (
        <table key={n} className="held"><caption>{l.text || `${t.form.line} ${n + 1}`}{load && <Link href={`/load/${load.id}`} className="link link-tall">{x.load} {load.ref ?? day(load.date)}</Link>}</caption>
          <thead><tr><td /><th scope="col">{x.on}</th><th scope="col">{x.in}</th></tr></thead>
          <tbody>{hold(i.kind, l, load, { payBy: b.prefs.payBy, slack: slackFor(b.known.slacks, i.party) }).filter((r) => r.is !== null || r.was !== null).map((r) => <tr key={r.key} className={r.same === false ? "is-off" : ""}><th scope="row">{x[r.key]}</th><td>{r.is === null ? "" : say[r.key](r.is)}</td><td>{r.was === null ? "" : say[r.key](r.was)}{r.same && <><Icon name="tick" size={18} className="ml-1.5 inline text-ok-ink" /><span className="sr-only">{t.money.fits}</span></>}</td></tr>)}</tbody>
        </table>
      );
    })}</div>
  );
}

function Sale({ i, b, s, email, inLang }: { i: Invoice; b: MoneyBook; s: S; email: string | null; inLang: unknown }) {
  const { t, lang } = s, x = t.sales, us = ownOf(b.company), paperLang = isPaperLang(inLang) ? inLang : i.country === "EE" ? "et" : i.country === "LV" ? "lv" : "en", first = i.creditOf ? (b.invoices.find((o) => o.id === i.creditOf)?.number ?? null) : null, back = b.invoices.find((o) => o.creditOf === i.id);
  const buyer = { name: i.party ?? "", country: i.country ?? "", code: i.code, vatNo: i.vatNo, address: i.address }, lacks = lacksForE(i, us, buyer), sum = sayMoney(leftOf(i) || (i.total ?? 0), lang, i.currency), n = i.number ?? "";
  const letter = [x.letter.open, "", i.late ? x.letter.late(n, sum, day(i.due)) : x.letter.text(n, sum, day(i.due)), "", x.letter.close, s.company.name];
  return (
    <>
      <div className="no-print">
        <Trail lang={lang} path={[[t.menu.money, "/money"], [t.money.tabs.out, "/money/out"]]} here={`${i.party}, ${i.number}`} />
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2"><h1>{i.party}, {i.number}</h1><InvoiceTag i={i} lang={lang} /></div>
        {i.creditOf && first && <p className="mt-2">{x.creditOf} <Link className="link" href={`/money/${i.creditOf}`}>{first}</Link></p>}
        {back && <p className="says says-bad mt-4">{x.creditDone} <Link className="link text-bad-ink!" href={`/money/${back.id}`}>{back.number}</Link></p>}
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <Print label={x.print} />
          {!i.creditOf && !back && <a className="btn btn-quiet" href={mailto(email, x.letter.subject(n), letter)}><Icon name="mail" />{i.late ? x.remind : x.mail}</a>}
          <More lang={lang} of={n} items={[!lacks.length && { icon: "file", text: x.e, href: `/money/${i.id}/file.xml` }, !i.creditOf && !back && !i.paid && { icon: "repeat", text: x.credit, sure: x.creditSure, yes: x.creditYes, go: takeBack.bind(null, i.id) }]} />
        </div>
        <p className="soft mt-3">{x.mailNote}{lacks.length > 0 && <> {x.eLacks} {lacks.map((k) => x.lacks[k]).join(", ")}. <Link href="/money/own" className="link">{t.money.tabs.own}</Link></>}</p>
        <nav aria-label={x.print} className="mt-5 flex flex-wrap gap-2">{PAPER_LANGS.map((p) => <Link key={p.key} href={`/money/${i.id}?in=${p.key}`} scroll={false} lang={p.key} aria-current={p.key === paperLang ? "true" : undefined} className="pill">{p.name}</Link>)}</nav>
      </div>
      <div className="mt-5"><SalePaper i={i} us={us} lang={paperLang} first={first} /></div>
      <div className="no-print mt-6 max-w-[860px]">{i.paid > 0 && !i.back && <p className="mb-3">{t.money.paid}: {sayMoney(i.paid, lang, i.currency)}. {leftOf(i) > 0 && <>{x.left}: <b>{sayMoney(leftOf(i), lang, i.currency)}</b></>}</p>}</div>
    </>
  );
}
