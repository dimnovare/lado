import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, desc, eq } from "drizzle-orm";
import { showKg } from "@/core/clean";
import { missingFor, openIn, stepFor } from "@/core/check";
import { FIELD_KEYS, isField, isWeight, type FieldKey } from "@/core/fields";
import { crossesBorder } from "@/core/forms";
import { weighs } from "@/core/setup";
import { routeKnown } from "@/core/registers";
import { db } from "@/db";
import { changes } from "@/db/schema";
import { dealOf, listDeals } from "@/db/money";
import { getPrefs } from "@/db/papers";
import { offLoads, slacksOf } from "@/db/slack";
import { known, listCardQuestions, listCards, listLoads, listOutlets } from "@/db/work";
import { countryList } from "@/text";
import { routeOf } from "@/ui/bits";
import { Copies } from "@/ui/copies";
import { GiveFile } from "@/ui/give-file";
import { Icon } from "@/ui/icons";
import { LoadPrices } from "@/ui/load-prices";
import { More } from "@/ui/more";
import { LoadSheet, PutBack } from "@/ui/load-sheet";
import { OffWeights } from "@/ui/off-weights";
import { show } from "@/ui/show";
import { valuesFor } from "@/ui/values";
import { loadPapers, session } from "@/app/session";
import { Trail } from "@/ui/trail";

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await session()).t.load.title });

const NAMES: FieldKey[] = ["sender", "fromPlace", "receiver", "toPlace", "material", "wasteCode", "carrier", "truck", "trailer"];

export default async function Page({ params }: PageProps<"/load/[id]">) {
  const [{ t, lang, company, prefs: own, may }, { id }] = await Promise.all([session(), params]), loads = await listLoads(await db(), company.id, true);
  const load = loads.find((l) => String(l.id) === id);
  if (!load && id !== "new") notFound();
  const names = Object.fromEntries(NAMES.map((f) => [f, known(loads, f).map((v) => show(f, v, lang))]));
  const values = Object.fromEntries(FIELD_KEYS.map((f) => [f, load && load[f] !== null ? (f.endsWith("Country") ? String(load[f]) : show(f, load[f], lang)) : ""])) as Record<FieldKey, string>;
  const base = await db(), prefs = await getPrefs(base, company.id), weighed = weighs(prefs.work, prefs.uses);
  if (!load) {
    return <><Trail lang={lang} path={[[t.menu.loads, "/loads"]]} here={t.load.new} /><h1>{t.load.new}</h1><p className="lead mb-7">{t.load.newLead}</p><LoadSheet id={null} lang={lang} values={values} asked={[]} known={names} countries={countryList(lang)} weighed={weighed} /></>;
  }
  const asked = openIn(load);
  const [papers, cards, outlets, past] = await Promise.all([loadPapers(load.id), listCards(base, company.id), listOutlets(base, company.id), base.select().from(changes).where(and(eq(changes.companyId, company.id), eq(changes.loadId, load.id))).orderBy(desc(changes.id)).limit(50)]);
  const off = offLoads([load], await slacksOf(base, company.id));
  const paid = may("approve") && (own.parts.includes("deals") || own.parts.includes("invoices")) ? { deal: dealOf(load, await listDeals(base, company.id)) } : null;
  const questions = asked.length + listCardQuestions([load]).length + papers.filter((p) => !p.settled).length;
  const n = t.load.next, ready = load.registers.filter((r) => stepFor(r, load) === "ready");
  const said = (field: string, v: string | null) => v === null ? t.load.nothing : v === "confirmed" ? t.load.confirmed : field === "there" ? `${showKg(Number(v))} ${t.weights.unit}` : isField(field) ? show(field, isWeight(field) ? Number(v) : v, lang) : v;
  return (
    <>
      <Trail lang={lang} path={[[t.menu.loads, "/loads"]]} here={routeOf(load, lang)} />
      <div className="mb-6 flex flex-wrap items-center justify-between gap-x-8 gap-y-3">
        <div><h1>{routeOf(load, lang)}</h1>{load.date && <p className="mt-1.5 text-[20px] text-soft">{show("date", load.date, lang)}</p>}</div>
      </div>
      {questions > 0 && may("loads") ? <p className="ask-note ask-go mb-7"><Icon name="ask" size={26} /><span>{n.ask}</span><Link href={`/check?load=${load.id}`} className="btn">{t.load.answer(questions)}</Link></p>
        : ready.length ? <p className="calm-note mb-7"><Icon name="tick" size={24} /><span>{n.ready(ready.join(", "))}</span><a href="#copies" className="link link-tall">{n.readyGo}</a></p>
          : questions === 0 && routeKnown(load) && load.date ? <p className="calm-note mb-7"><Icon name="tick" size={24} /><span>{load.registers.length ? n.sent : n.none}</span><Link href="/give" className="link link-tall">{n.more}</Link></p> : null}
      {Object.keys(load.records).length > 0 && <p className="soft mb-5 max-w-[70ch]">{t.load.changedAfter}</p>}
      <LoadSheet id={load.id} lang={lang} values={values} asked={asked.map((q) => q.field)} known={names} countries={countryList(lang)} weighed={weighed} />
      <div id="copies" className="scroll-mt-6" /><Copies id={load.id} lang={lang} copies={load.registers.map((r) => ({
        register: r, step: stepFor(r, load), number: load.records[r] ?? "", missing: missingFor(r, load, load.confirmed).length + (load.lacks[r] ?? []).reduce((n, x) => n + x.keys.length, 0),
        values: valuesFor(r, load, cards, t, lang), says: outlets[r].how === "button" || outlets[r].how === "self" ? t.send.chosen : t.load.copyHow(r),
      }))} />
      {(load.registers.length > 0 || !routeKnown(load) || questions > 0 || !load.date) && <p className="mt-5 text-soft">{load.registers.length ? t.load.copiesLead : routeKnown(load) ? t.load.noCopies : t.load.noRoute}</p>}
      {load.there && load.kg && <section id="there" className="mt-12"><h2>{t.weights.there}</h2>{off.length ? <OffWeights list={off} cards={cards} office={may("loads")} lang={lang} link={false} /> : <p className="mt-2">{t.weights.pair(showKg(load.kg), showKg(load.there))}</p>}</section>}
      {may("approve") && <div className="mt-12">
        <section id="papers" className="scroll-mt-6">
          <h2>{t.papers.inLoad}</h2>
          {papers.length ? (
            <ul className="rows mt-4 mb-4">
              {papers.map((p) => <li key={p.id}><Link className="row" href={`/paper/${p.id}`}><Icon name={p.type.startsWith("image/") ? "photo" : "paper"} size={24} className="text-act" /><span className="min-w-0 flex-1 basis-[180px]"><b className="font-semibold">{t.paper.kinds[p.kind]}</b><span className="soft small block break-all">{p.name}</span></span>{!p.settled && <span className="tag tag-wait">{t.papers.waiting}</span>}</Link></li>)}
            </ul>
          ) : <p className="soft mt-2 mb-4">{t.papers.inLoadNone}</p>}
          <div className="flex flex-wrap items-start gap-3"><GiveFile lang={lang} small={t.papers.add} load={load.id} />{crossesBorder(load) && <More lang={lang} button={{ icon: "print", text: t.papers.print }} items={(["cmr", "annex"] as const).map((k) => ({ icon: "print", text: t.papers[k], href: `/load/${load.id}/${k}` }))} />}</div>
          {crossesBorder(load) && <p className="soft small mt-2 max-w-[60ch]">{t.papers.printLead}</p>}
        </section>
      </div>}
      {paid && <LoadPrices id={load.id} lang={lang} kg={load.kg} own={{ buy: load.buy, sell: load.sell, haul: load.haul }} deal={paid.deal && paid.deal.step !== "no" ? { id: paid.deal.id, ref: paid.deal.ref, buy: paid.deal.buy, sell: paid.deal.sell, haul: paid.deal.haul } : null} />}
      {past.length > 0 && (
        <details className="copy mt-12 border-t!">
          <summary><b className="copy-name flex-1">{t.load.history}</b><span className="soft">{past.length}</span><Icon name="down" size={20} className="turn text-act" /></summary>
          <ul className="copy-in divide-y divide-line">
            {past.map((c, i) => <li key={c.id} className="flex flex-wrap gap-x-4 py-2"><span className="w-[110px] text-soft">{c.createdAt.slice(0, 10).split("-").reverse().join(".")}</span><span><b className="font-semibold">{isField(c.field) ? t.field[c.field] : c.field === "there" ? t.weights.there : c.field}</b>: {t.ask.fromTo(said(c.field, c.before), said(c.field, c.after))}{(c.who || t.by[c.by]) && <span className="soft break-words">, {[t.by[c.by], c.who].filter(Boolean).join(", ")}</span>}{may("loads") && isField(c.field) && c.after !== "confirmed" && String(load[c.field] ?? "") === (c.after ?? "") && past.findIndex((o) => o.field === c.field) === i && <PutBack id={load.id} field={c.field} raw={c.before ?? ""} what={t.field[c.field]} lang={lang} />}</span></li>)}
          </ul>
        </details>
      )}
    </>
  );
}
