import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { showDate } from "@/core/clean";
import { db } from "@/db";
import { listBin } from "@/db/bin";
import { routeOf } from "@/ui/bits";
import { BinLink } from "@/ui/bin-button";
import { GiveFile } from "@/ui/give-file";
import { show } from "@/ui/show";
import { allPapers, companyLoads, session } from "@/app/session";

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await session()).t.papers.title });
const PAGE = 100;

export default async function Page({ searchParams }: PageProps<"/papers">) {
  const [{ t, lang, company, may }, loads, q] = await Promise.all([session(), companyLoads(), searchParams]), x = t.papers;
  if (!may("approve")) redirect("/no-right");
  const papers = await allPapers(), binned = may("loads") ? (await listBin(await db(), company.id, ["paper"])).length : 0, has = new Set(papers.map((p) => p.loadId)), bare = loads.filter((l) => !has.has(l.id));
  const without = q.show === "without", most = Math.min(Math.max(Number(q.most) || PAGE, PAGE), 5000), byId = new Map(loads.map((l) => [l.id, l]));
  const tabs = [[false, x.all, papers.length], [true, x.without, bare.length]] as const, size = without ? bare.length : papers.length;
  return (
    <div className="mx-auto max-w-[900px]">
      <h1>{x.title}</h1>
      <p className="lead">{x.lead}</p>
      <div className="mt-6"><GiveFile lang={lang} small={x.add} /></div>
      {loads.length + papers.length > 0 && (
        <nav aria-label={x.title} className="mt-8 flex flex-wrap gap-2">
          {tabs.map(([on, name, n]) => (
            <Link key={name} href={on ? "/papers?show=without" : "/papers"} scroll={false} aria-current={on === without ? "true" : undefined} className={`inline-flex min-h-[44px] items-center gap-2 rounded-lg px-3.5 text-[17px] font-semibold ${on === without ? "bg-act text-white" : "bg-sheet text-ink ring-1 ring-line ring-inset hover:ring-soft"}`}>{name} <span className={on === without ? "" : "text-soft"}>{n}</span></Link>
          ))}
        </nav>
      )}
      {size === 0 ? <p className="sheet mt-4 px-5 py-7">{without && loads.length ? x.lacks(0) : <><b>{x.none}</b> {x.noneText}</>}</p> : (
        <ul className="rows mt-4">
          {without
            ? bare.slice(0, most).map((l) => <li key={l.id}><Link className="row" href={`/load/${l.id}#papers`}><span className="min-w-0"><b className="font-semibold">{routeOf(l, lang)}</b><span className="soft small block">{[l.date && show("date", l.date, lang), l.ref, l.truck].filter(Boolean).join(", ")}</span></span></Link></li>)
            : papers.slice(0, most).map((p) => {
              const l = p.loadId ? byId.get(p.loadId) : null;
              return <li key={p.id}><Link className="row" href={`/paper/${p.id}`}><span className="min-w-0 flex-1 basis-[260px]"><b className="font-semibold">{t.paper.kinds[p.kind]}</b><span className="soft small block break-words">{l ? [routeOf(l, lang), l.date && show("date", l.date, lang)].filter(Boolean).join(", ") : x.noLoad}</span><span className="soft small block break-all">{p.name}, {showDate(p.createdAt.slice(0, 10))}</span></span>{!p.settled && <span className="tag tag-wait">{l ? x.waiting : x.waits}</span>}</Link></li>;
            })}
        </ul>
      )}
      {size > most && <p className="mt-5"><Link href={`/papers?${new URLSearchParams({ ...(without && { show: "without" }), most: String(most + 200) })}`} scroll={false} className="btn btn-quiet">{t.loads.more}</Link></p>}
      <BinLink n={binned} lang={lang} />
    </div>
  );
}
