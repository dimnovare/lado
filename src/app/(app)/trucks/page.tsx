import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { session } from "@/app/session";
import { daysBetween, PLACES, type Place } from "@/core/board";
import { partyKey } from "@/core/cards";
import { showDate, showKg } from "@/core/clean";
import { crossesBorder } from "@/core/forms";
import { db } from "@/db";
import { board, lastCarrier, type OnBoard } from "@/db/deals";
import { offLoads, slacksOf } from "@/db/slack";
import { listCards, listLoads } from "@/db/work";
import { routeOf } from "@/ui/bits";
import { showWeight } from "@/ui/show";
import { GiveFile } from "@/ui/give-file";
import { LoadTabs } from "@/ui/load-tabs";
import { OffWeights } from "@/ui/off-weights";
import { today } from "@/ui/picks";
import { Arrived, LoadedForm, TruckForm, TruckMenu } from "@/ui/truck-panel";

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await session()).t.trucks.title });
const PAGE = 6;

export default async function Page({ searchParams }: PageProps<"/trucks">) {
  const { t, lang, company, prefs, may } = await session(), q = await searchParams, x = t.trucks;
  if (!prefs.parts.includes("trucks")) redirect("/settings/parts");
  const base = await db(), [all, cards, slacks] = await Promise.all([listLoads(base, company.id, true), listCards(base, company.id), slacksOf(base, company.id)]), off = offLoads(all, slacks), on = await board(base, company.id, all), now = today(), office = may("loads");
  // The paper that is out the longest comes first; everything else stands in the order of its day.
  const mail = (name: string | null) => (name && cards.get(partyKey(name))?.email) || "";
  const Card = ({ load: l, place }: OnBoard) => {
    const out = daysBetween(l.arrived ?? l.date ?? now, now), last = place === "needs" ? lastCarrier(all, l) : null;
    const to = <Link href={`/load/${l.id}`} className="link link-tall min-w-0 font-semibold no-underline! hover:underline!">{routeOf(l, lang)}</Link>;
    return (
      <li className="sheet truck">
        {office ? <TruckMenu id={l.id} name={l.ref ?? routeOf(l, lang)} place={place} email={mail(l.carrier)} border={crossesBorder(l)} lang={lang}>{to}</TruckMenu> : to}
        <p className="soft small">{[l.date && showDate(l.date), l.ref, l.material, l.kg && showWeight(l.kg, lang)].filter(Boolean).join(", ")}</p>
        {l.truck && <p className="small">{[l.truck, l.carrier].filter(Boolean).join(", ")}</p>}
        {l.there && l.kg !== l.there && <p className="small">{x.weighed(showKg(l.there))}</p>}
        {place === "paper" && out > 7 && <p className="tag tag-wait mt-2">{x.days(out)}</p>}
        {office && <>
          {last && <p className="small mt-1">{x.last(last)}</p>}
          {place === "needs" && <TruckForm id={l.id} truck={l.truck ?? ""} carrier={l.carrier ?? last ?? ""} lang={lang} />}
          {place === "found" && <LoadedForm id={l.id} lang={lang} />}
          {place === "road" && <Arrived id={l.id} lang={lang} />}
          {place === "paper" && <div className="mt-3"><GiveFile lang={lang} small={x.paper} load={l.id} /></div>}
        </>}
      </li>
    );
  };
  return (
    <>
      <LoadTabs lang={lang} on="/trucks" papers={may("approve")} />
      <h1>{x.title}</h1><p className="lead">{x.lead}</p>
      {office && prefs.parts.includes("deals") && <p className="mt-3"><Link href="/deals" className="link link-tall">{x.plan}</Link></p>}
      {off.length > 0 && <section id="off" className="mt-8 mb-12 scroll-mt-6"><h2>{t.weights.off} <span className="soft font-normal">{off.length}</span></h2><p className="soft mt-1 max-w-[70ch]">{t.weights.offLead}</p><OffWeights list={q.all === "off" ? off : off.slice(0, PAGE)} cards={cards} office={office} lang={lang} />{off.length > PAGE && q.all !== "off" && <Link href="/trucks?all=off#off" className="btn btn-quiet btn-small mt-3">{x.more(off.length - PAGE)}</Link>}</section>}
      <div className="lanes">
        {PLACES.map((p: Place) => {
          const list = on.filter((o) => o.place === p), most = q.all === p ? list.length : PAGE;
          return <section key={p} id={p} aria-labelledby={`h-${p}`}><h2 id={`h-${p}`}>{x.place[p]} <span className="soft font-normal">{list.length}</span></h2>{list.length ? <ul>{list.slice(0, most).map((o) => <Card key={o.load.id} {...o} />)}</ul> : <p className="soft mt-3">{x.none[p]}</p>}{list.length > most && <Link href={`/trucks?all=${p}#${p}`} className="btn btn-quiet btn-small mt-3">{x.more(list.length - most)}</Link>}</section>;
        })}
      </div>
      <p className="soft mt-8 max-w-[70ch]">{x.foot}</p>
    </>
  );
}
