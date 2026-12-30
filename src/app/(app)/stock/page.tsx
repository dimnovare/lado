import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { dropYard } from "@/app/day-actions";
import { companyLoads, session } from "@/app/session";
import { showCode } from "@/core/clean";
import { fileAmount, sayAmount } from "@/core/money";
import { db } from "@/db";
import { stock } from "@/db/deals";
import { known } from "@/db/work";
import { Icon } from "@/ui/icons";
import { day } from "@/ui/money-words";
import { More } from "@/ui/more";
import { NewYard, PileForm, SortForm } from "@/ui/yard-panel";

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await session()).t.stock.title });
export default async function Page() {
  const { t, lang, company, prefs, may } = await session(), x = t.stock, office = may("loads");
  if (!prefs.parts.includes("stock")) redirect("/settings/parts");
  const loads = await companyLoads(), yards = await stock(await db(), company.id, company.name, loads), places = [...new Set([...known(loads, "toPlace"), ...known(loads, "fromPlace")])].slice(0, 200), t1 = (kg: number) => sayAmount(Math.round(kg / 10) * 10, lang);
  if (!yards.length) return <section className="mx-auto max-w-[640px] py-6 md:py-14"><h1>{x.none}</h1><p className="mt-4 text-[20px]">{x.noneText}</p>{office && <NewYard places={places} lang={lang} />}</section>;
  return (
    <>
      <h1>{x.title}</h1><p className="lead">{x.lead}</p>
      {yards.map(({ yard, piles, moves }) => (
        <section key={yard.id} className="mt-10"><div className="mb-3 flex items-center justify-between gap-4"><h2>{yard.name}{yard.place !== yard.name && <span className="soft text-[17px] font-normal"> {yard.place}</span>}</h2>{office && <More lang={lang} of={yard.name} items={[{ icon: "bin", text: x.remove, sure: x.removeSure, go: dropYard.bind(null, yard.id) }]} />}</div>
          {piles.length ? <ul className="piles">{piles.map((p) => {
            const over = p.limit !== null && p.kg > p.limit, full = !over && p.trucks === 0, name = `${showCode(p.code)} ${p.material ?? ""}`.trim();
            return <li key={p.code}><div className="pile"><span><b className="font-semibold">{showCode(p.code)}</b><span className="soft small block break-words">{p.material}</span></span>
              {p.limit !== null ? <span className={`limit ${over ? "is-over" : full ? "is-full" : ""}`} aria-hidden><i style={{ width: `${Math.max(0, Math.min(100, (p.kg * 100) / p.limit))}%` }} /></span> : <span />}
              <span className="font-semibold">{p.limit !== null ? x.of(t1(p.kg), t1(p.limit)) : x.only(t1(p.kg))}</span>
              <span>{p.kg < 0 ? <span className="tag bg-bad whitespace-normal! text-bad-ink">{x.minus}</span> : over ? <span className="tag bg-bad whitespace-normal! text-bad-ink">{x.over}</span> : full ? <span className="tag tag-wait"><Icon name="wait" size={17} />{x.room(0)}</span> : p.trucks !== null ? x.room(p.trucks) : ""}</span></div>
              {office && <PileForm yard={yard.id} code={p.code} name={name} limit={p.limit === null ? "" : fileAmount(p.limit)} lang={lang} />}</li>;
          })}</ul> : <p className="sheet px-5 py-5">{x.empty}</p>}
          {office && piles.length > 0 && <div className="mt-5"><SortForm yard={yard.id} lang={lang} codes={piles.map((p) => ({ value: showCode(p.code), name: `${showCode(p.code)} ${p.material ?? ""}`.trim() }))} /></div>}
          {moves.length > 0 && <details className="copy"><summary><b className="flex-1">{x.moves}</b><span className="soft">{moves.length}</span><Icon name="down" size={20} className="turn text-act" /></summary><ul className="copy-in">{moves.slice(0, 200).map((m) => <li key={m.id} className="flex flex-wrap gap-x-5 py-1"><span className="soft">{day(m.date)}</span><span>{showCode(m.wasteCode)}</span><b className="font-semibold">{m.kg > 0 ? "+" : ""}{sayAmount(m.kg, lang)} t</b><span className="soft">{x.why[m.why]}</span></li>)}</ul></details>}
        </section>
      ))}
      {office && <details className="mt-10"><summary className="link link-tall">{x.another}</summary><NewYard places={places} lang={lang} /></details>}
    </>
  );
}
