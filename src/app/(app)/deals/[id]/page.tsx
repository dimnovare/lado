import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { room } from "@/app/ask";
import { sayDeal } from "@/app/day-actions";
import { session } from "@/app/session";
import { leftOfLoad } from "@/core/board";
import { showDate } from "@/core/clean";
import { sayAmount, sayMoney } from "@/core/money";
import { db } from "@/db";
import { listDeals } from "@/db/deals";
import { priced } from "@/db/money";
import { listLoads } from "@/db/work";
import { countryList } from "@/text";
import { DealBar, DealTag, knownFor, progress, typedDeal } from "@/ui/deal-bits";
import { DealForm, DealYes, PlanLoads } from "@/ui/deal-form";
import { day } from "@/ui/money-words";
import { More } from "@/ui/more";
import { showWeight } from "@/ui/show";
import { today } from "@/ui/picks";
import { Trail } from "@/ui/trail";

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await session()).t.deals.title });
export default async function Page({ params }: PageProps<"/deals/[id]">) {
  const { t, lang, company, may } = await room("deals", "loads"), { id } = await params, base = await db(), [deals, loads] = await Promise.all([listDeals(base, company.id), listLoads(base, company.id, true)]);
  const d = deals.find((o) => String(o.id) === id), x = t.deals;
  if (!d) notFound();
  const name = `${d.material ?? d.ref}, ${t.ask.fromTo(d.seller ?? d.fromPlace ?? "?", d.buyer ?? d.toPlace ?? "?")}`;
  const p = progress(d, loads, deals), first = typedDeal(d), results = p.gone.map((l) => { const m = priced(l, deals); return leftOfLoad(m.agreed, m.kg); }), result = results.reduce<number>((n, r) => n + (r ?? 0), 0);
  const next = new Date(Date.parse(today()) + 86_400_000).toISOString().slice(0, 10), mine = [...p.mine].sort((a, b) => (b.date ?? "9").localeCompare(a.date ?? "9"));
  return (
    <>
      <Trail lang={lang} path={[[t.menu.deals, "/deals"]]} here={name} />
      <div className="mb-7 flex items-start justify-between gap-4"><div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-8 gap-y-3"><h1>{name}</h1><p className="flex flex-wrap items-center gap-3"><DealTag d={d} lang={lang} />{d.step === "yes" && d.yesBy && <span className="soft small">{day(d.yesAt?.slice(0, 10) ?? null)}, {d.yesBy}</span>}</p></div>
        <More lang={lang} items={[{ icon: "copy", text: x.copy, href: `/deals/new?like=${d.id}` }, d.step === "yes" && { icon: "tick", text: x.done, go: sayDeal.bind(null, d.id, "done") }, (d.step === "done" || d.step === "no") && may("approve") && { icon: "repeat", text: x.again, go: sayDeal.bind(null, d.id, d.step === "done" ? "yes" : "wait") }]} /></div>
      {d.step === "wait" && <div className="ask-note mb-6 flex flex-wrap items-center justify-between gap-x-6 gap-y-3"><b>{x.steps.wait}</b><DealYes id={d.id} lang={lang} agree={may("approve")} /></div>}
      <DealForm key={d.id} id={d.id} first={first} known={knownFor(loads)} countries={countryList(lang)} lang={lang} note={d.step === "yes"} can={d.step === "wait" || d.step === "yes"} />
      <div className="mt-12 grid items-start gap-x-10 gap-y-10 lg:grid-cols-[1.7fr_1fr]">
        <section><h2 className="mb-3">{x.loads}</h2>
          {mine.length ? <ul className="rows">{mine.slice(0, 200).map((l) => { const m = priced(l, deals), left = l.planned ? null : leftOfLoad(m.agreed, m.kg); return <li key={l.id}><Link href={`/load/${l.id}`} className="row"><span className="min-w-0 flex-1 basis-[200px]"><b className="font-semibold">{l.date ? showDate(l.date) : ""} {l.ref}</b><span className="soft small block">{[l.truck, l.kg && showWeight(l.kg, lang)].filter(Boolean).join(", ")}</span></span>{l.planned ? <span className="tag tag-go">{x.planned}</span> : left !== null && <span className={`money ${left < 0 ? "text-bad-ink" : ""}`}>{sayMoney(left, lang)}</span>}</Link></li>; })}</ul> : <p className="sheet px-5 py-5">{t.loads.none}</p>}
        </section>
        <aside className="grid gap-6">
          <div className="sheet px-6 py-5"><DealBar d={d} kg={p.kg} lang={lang} />{d.kg !== null && <p className="mt-3">{p.rest ? x.rest(sayAmount(p.rest, lang), p.trucks) : x.full} {p.planned > 0 && x.already(p.planned)}</p>}{results.some((r) => r !== null) && <dl className="sums mt-3"><div><dt>{x.result}</dt><dd className={`money ${result < 0 ? "text-bad-ink" : ""}`}>{sayMoney(result, lang)}</dd></div></dl>}</div>
          {d.step === "yes" && <div className="sheet px-6 py-5"><h2>{x.planTitle}</h2><p className="mt-1 mb-4">{x.planLead}</p><PlanLoads id={d.id} tomorrow={next} lang={lang} /></div>}
        </aside>
      </div>
    </>
  );
}
