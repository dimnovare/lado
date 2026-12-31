import Link from "next/link";
import { stepOf, type Step } from "@/core/check";
import { finds, nearest } from "@/core/find";
import { showDate } from "@/core/clean";
import { countOpen } from "@/db/work";
import type { Metadata } from "next";
import { Icon } from "@/ui/icons";
import { FindBox, NothingFound } from "@/ui/find-box";
import { LoadsTable } from "@/ui/loads-table";
import { Pills } from "@/ui/money-bits";
import { PracticeButton } from "@/ui/practice-button";
import { companyLoads, openPapers, session } from "@/app/session";
import { idsOf } from "@/core/way";

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await session()).t.menu.loads });
const TABS = ["all", "waits", "ready", "sent"] as const;
const PAGE = 100;

export default async function Page({ searchParams }: PageProps<"/loads">) {
  const [{ t, lang }, loads, papers, q] = await Promise.all([session(), companyLoads(), openPapers(), searchParams]);
  if (!loads.length && !papers.length) {
    return (
      <section className="empty">
        <h1>{t.loads.empty}</h1>
        <p className="mt-4 text-[20px]">{t.loads.emptyText}</p>
        <div className="mt-8 flex flex-wrap gap-3"><Link href="/give" className="btn">{t.nav.give}</Link><PracticeButton label={t.loads.example} /></div>
      </section>
    );
  }
  const steps = new Map(loads.map((l) => [l.id, stepOf(l)]));
  const count = (s: Step) => [...steps.values()].filter((v) => v === s).length;
  const open = countOpen(loads) + papers.length;
  const tab = TABS.find((x) => x === q.show) ?? "all";
  const find = typeof q.find === "string" ? q.find.slice(0, 100) : "", fits = finds(find);
  const found = loads.filter((l) => (tab === "all" || steps.get(l.id) === tab) && fits(l.ref, l.sender, l.fromPlace, l.receiver, l.toPlace, l.material, l.carrier, l.truck, l.trailer, l.wasteCode, l.ticket, l.date && showDate(l.date), ...Object.values(l.records)));
  const most = Math.min(Math.max(Number(q.most) || PAGE, PAGE), 5000);
  const link = (set: Record<string, string>) => { const p = new URLSearchParams({ ...(tab !== "all" && { show: tab }), ...(find && { find }), ...set }); if (p.get("show") === "all") p.delete("show"); return p.size ? `/loads?${p}` : "/loads"; };

  return (
    <>
      <div className="page-head"><h1>{t.menu.loads}</h1><Link href="/load/new" className="btn btn-quiet"><Icon name="plus" size={20} />{t.load.new}</Link></div>
      {open > 0 ? <p className="ask-note ask-go"><Icon name="ask" size={26} /><span>{t.loads.questions(open)}</span><Link href="/check" className="btn">{t.loads.answer}</Link></p> : <p className="calm-note"><Icon name="tick" size={24} /><span>{t.loads.allGood}</span><Link href="/send" className="link link-tall">{t.ask.toSend}</Link></p>}
      <div className="list-head">
        <Pills label={t.nav.loads} on={tab} items={TABS.map((x) => ({ key: x, name: { all: t.loads.all, waits: t.loads.open, ready: t.loads.ready, sent: t.loads.done }[x], n: x === "all" ? loads.length : count(x), href: link({ show: x }) }))} />
        <FindBox lang={lang} name={t.loads.search} hint={t.loads.searchHint} />
      </div>
      {found.length ? <LoadsTable loads={found.slice(0, most)} lang={lang} all={idsOf(found, most)} /> : <NothingFound lang={lang} typed={find} near={find ? nearest(find, loads.flatMap((l) => [l.sender, l.fromPlace, l.receiver, l.toPlace, l.material, l.carrier].filter((x): x is string => !!x))) : null} all="/loads" />}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-4">
        <p className="flex flex-wrap items-center gap-x-6 text-soft"><span>{t.loads.count(found.length)}</span><a href="/table.xlsx" className="link link-tall gap-2"><Icon name="file" size={20} />{t.loads.download}</a></p>
        {found.length > most && <Link href={link({ most: String(most + 200) })} scroll={false} className="btn btn-quiet">{t.loads.more}</Link>}
      </div>
    </>
  );
}
