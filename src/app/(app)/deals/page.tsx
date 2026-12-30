import type { Metadata } from "next";
import Link from "next/link";
import { room } from "@/app/ask";
import { session } from "@/app/session";
import { leftPerTonne } from "@/core/board";
import { showDate } from "@/core/clean";
import { sayPrice } from "@/core/money";
import { plain } from "@/core/places";
import { db } from "@/db";
import { listDeals } from "@/db/deals";
import { listLoads } from "@/db/work";
import { DealBar, DealTag, pricesOf, progress } from "@/ui/deal-bits";
import { Icon } from "@/ui/icons";
import { Pills, Search } from "@/ui/money-bits";

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await session()).t.deals.title });
const SHOW = { open: ["wait", "yes"], done: ["done"], no: ["no"], all: ["wait", "yes", "done", "no"] } as const;
type Show = keyof typeof SHOW;

export default async function Page({ searchParams }: PageProps<"/deals">) {
  const { t, lang, company } = await room("deals", "loads"), q = await searchParams, x = t.deals, base = await db(), [deals, loads] = await Promise.all([listDeals(base, company.id), listLoads(base, company.id, true)]);
  if (!deals.length) return <section className="mx-auto max-w-[640px] py-6 md:py-14"><h1>{x.none}</h1><p className="mt-4 text-[20px]">{x.noneText}</p><p className="mt-8"><Link href="/deals/new" className="btn">{x.add}</Link></p></section>;
  const show: Show = typeof q.show === "string" && Object.hasOwn(SHOW, q.show) ? (q.show as Show) : "open", find = typeof q.find === "string" ? q.find.slice(0, 100) : "", words = plain(find).split(" ").filter(Boolean);
  const list = deals.filter((d) => (SHOW[show] as readonly string[]).includes(d.step) && words.every((w) => ` ${plain([d.ref, d.material, d.seller, d.buyer, d.fromPlace, d.toPlace, d.wasteCode].filter(Boolean).join(" "))}`.includes(w))).sort((a, b) => Number(b.step === "wait") - Number(a.step === "wait"));
  const n = (s: Show) => deals.filter((d) => (SHOW[s] as readonly string[]).includes(d.step)).length, names = { open: x.open, done: x.steps.done, no: x.refused, all: x.all };
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4"><div><h1>{x.title}</h1><p className="lead">{x.lead}</p></div><Link href="/deals/new" className="btn"><Icon name="plus" />{x.add}</Link></div>
      <div className="mt-8 mb-4 flex flex-wrap items-end justify-between gap-x-6 gap-y-4"><Pills label={x.title} on={show} items={(Object.keys(SHOW) as Show[]).map((s) => ({ key: s, name: names[s], n: n(s), href: s === "open" ? "/deals" : `/deals?show=${s}` }))} /><Search action="/deals" hint={x.find} value={find} keep={show === "open" ? {} : { show }} /></div>
      {list.length ? <ul className="rows">{list.map((d) => { const p = progress(d, loads, deals), left = leftPerTonne(pricesOf(d)); return (
        <li key={d.id}><Link href={`/deals/${d.id}`} className="row row-deal">
          <span className="min-w-0"><b className="font-semibold break-words">{d.material ?? d.ref}, {t.ask.fromTo(d.seller ?? d.fromPlace ?? "?", d.buyer ?? d.toPlace ?? "?")}</b><span className="soft small block">{[d.ref, d.until && `${x.f.until.toLowerCase()} ${showDate(d.until)}`].filter(Boolean).join(", ")}</span></span>
          <span className="min-w-0"><DealBar d={d} kg={p.kg} lang={lang} /></span>
          <span className="money">{left !== null && <><span className={left < 0 ? "text-bad-ink" : ""}>{sayPrice(left, lang)}</span><span className="soft small block font-normal">{x.left}</span></>}</span>
          <DealTag d={d} lang={lang} />
        </Link></li>); })}</ul> : <p className="sheet px-5 py-8">{t.loads.none}</p>}
    </>
  );
}
