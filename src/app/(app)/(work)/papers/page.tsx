import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { papersOfInvoices } from "@/db/money";
import { bringBack, throwPaper } from "@/app/actions";
import { showDate } from "@/core/clean";
import { finds, nearest } from "@/core/find";
import { routeOf } from "@/ui/bits";
import { FindBox, NothingFound } from "@/ui/find-box";
import { GiveFile } from "@/ui/give-file";
import { Icon } from "@/ui/icons";
import { Pills } from "@/ui/money-bits";
import { show } from "@/ui/show";
import { ToBin } from "@/ui/trash";
import { allPapers, companyLoads, session } from "@/app/session";

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await session()).t.papers.title });
const PAGE = 100;

export default async function Page({ searchParams }: PageProps<"/papers">) {
  const [{ t, lang, may, company }, loads, q] = await Promise.all([session(), companyLoads(), searchParams]), x = t.papers;
  if (!may("approve")) redirect("/no-right");
  const [papers, billed] = await Promise.all([allPapers(), papersOfInvoices(await db(), company.id)]), has = new Set(papers.map((p) => p.loadId)), bare = loads.filter((l) => !has.has(l.id)), open = papers.filter((p) => !p.settled), byId = new Map(loads.map((l) => [l.id, l]));
  const tab = q.show === "without" || q.show === "open" ? q.show : "all", most = Math.min(Math.max(Number(q.most) || PAGE, PAGE), 5000), find = typeof q.find === "string" ? q.find.slice(0, 100) : "", fits = finds(find);
  const of = (l?: (typeof loads)[number] | null) => (l ? [l.ref, l.truck, l.sender, l.fromPlace, l.receiver, l.toPlace, l.date && showDate(l.date)] : []);
  const without = bare.filter((l) => fits(...of(l))), list = (tab === "open" ? open : papers).filter((p) => fits(p.name, t.paper.kinds[p.kind], ...of(p.loadId ? byId.get(p.loadId) : null))), size = tab === "without" ? without.length : list.length;
  const link = (set: Record<string, string>) => { const p = new URLSearchParams({ ...(tab !== "all" && { show: tab }), ...(find && { find }), ...set }); if (p.get("show") === "all") p.delete("show"); return p.size ? `/papers?${p}` : "/papers"; };
  return (
    <>
      <div className="page-head"><div><h1>{x.title}</h1><p className="lead">{x.lead}</p></div><GiveFile lang={lang} small={x.add} /></div>
      {loads.length + papers.length > 0 && (
        <div className="list-head">
          <Pills label={x.title} on={tab} items={[{ key: "all", name: x.all, n: papers.length, href: link({ show: "all" }) }, ...(open.length ? [{ key: "open", name: x.open, n: open.length, href: link({ show: "open" }) }] : []), { key: "without", name: x.without, n: bare.length, href: link({ show: "without" }) }]} />
          <FindBox lang={lang} name={t.find.open} hint={x.findHint} />
        </div>
      )}
      {size === 0 ? (find ? <NothingFound lang={lang} typed={find} near={nearest(find, [...papers.map((p) => p.name), ...loads.flatMap((l) => [l.fromPlace, l.toPlace, l.sender, l.receiver].filter((v): v is string => !!v))])} all="/papers" /> : <p className="sheet mt-4 px-5 py-7">{tab === "without" && loads.length ? x.lacks(0) : <><b>{x.none}</b> {x.noneText}</>}</p>) : (
        <ul className="rows">
          {tab === "without"
            ? without.slice(0, most).map((l) => <li key={l.id}><Link className="row row-i" href={`/load/${l.id}#papers`}><Icon name="loads" size={24} /><span className="min-w-0 flex-1"><b className="font-semibold">{routeOf(l, lang)}</b><span className="soft small block">{[l.date && show("date", l.date, lang), l.ref, l.truck].filter(Boolean).join(", ")}</span></span></Link></li>)
            : list.slice(0, most).map((p) => {
              const l = p.loadId ? byId.get(p.loadId) : null;
              return <li key={p.id} className="row-act"><Link className="row row-i" href={`/paper/${p.id}`}><Icon name={p.type.startsWith("image/") ? "photo" : "paper"} size={24} /><span className="min-w-0 flex-1 basis-[240px]"><b className="font-semibold">{l ? routeOf(l, lang) : x.noLoad}</b><span className="soft small block break-words">{[t.paper.kinds[p.kind], l?.date && show("date", l.date, lang), l?.ref, p.name].filter(Boolean).join(", ")}</span></span>{!p.settled && <span className="tag tag-wait"><Icon name="wait" size={17} />{l ? x.waiting : x.waits}</span>}</Link>{/* The paper behind an invoice stays as long as the invoice does. */ may("loads") && !billed.has(p.id) && <ToBin lang={lang} name={p.name} go={stays.bind(null, p.id)} back={bringBack} />}</li>;
            })}
        </ul>
      )}
      {size > most && <p className="mt-5"><Link href={link({ most: String(most + 200) })} scroll={false} className="btn btn-quiet">{t.loads.more}</Link></p>}
    </>
  );
}
/** From the list a paper goes into the bin and the list stays where it is. */
async function stays(id: number) {
  "use server";
  const r = await throwPaper(id);
  return r && { bin: r.bin };
}
