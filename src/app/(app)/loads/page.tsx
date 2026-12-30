import Link from "next/link";
import { stepOf, type Step } from "@/core/check";
import { plain } from "@/core/places";
import { countOpen } from "@/db/work";
import type { Metadata } from "next";
import { Icon } from "@/ui/icons";
import { LoadTabs } from "@/ui/load-tabs";
import { More } from "@/ui/more";
import { LoadsTable } from "@/ui/loads-table";
import { PracticeButton } from "@/ui/practice-button";
import { companyLoads, openPapers, session } from "@/app/session";

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await session()).t.menu.loads });
const TABS = ["all", "waits", "ready", "sent"] as const;
const PAGE = 100;

export default async function Page({ searchParams }: PageProps<"/loads">) {
  const [{ t, lang, prefs, may }, loads, papers, q] = await Promise.all([session(), companyLoads(), openPapers(), searchParams]);
  if (!loads.length && !papers.length) {
    return (
      <section className="mx-auto max-w-[640px] py-6 md:py-14">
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
  const words = plain(typeof q.find === "string" ? q.find : "").split(" ").filter(Boolean);
  const hay = (l: (typeof loads)[number]) => ` ${plain([l.ref, l.sender, l.fromPlace, l.receiver, l.toPlace, l.material, l.carrier, l.truck, l.trailer, l.wasteCode, ...Object.values(l.records)].filter(Boolean).join(" "))}`;
  const found = loads.filter((l) => (tab === "all" || steps.get(l.id) === tab) && words.every((w) => hay(l).includes(w)));
  const most = Math.min(Math.max(Number(q.most) || PAGE, PAGE), 5000);
  const link = (set: Record<string, string>) => { const p = new URLSearchParams({ ...(tab !== "all" && { show: tab }), ...(words.length && { find: String(q.find) }), ...set }); if (p.get("show") === "all") p.delete("show"); return p.size ? `/loads?${p}` : "/loads"; };

  return (
    <>
      {prefs.parts.includes("trucks") && <LoadTabs lang={lang} on="/loads" papers={may("approve")} />}
      <section className={`flex flex-wrap items-center justify-between gap-x-8 gap-y-4 ${open ? "rounded-[6px] bg-ask px-5 py-5 text-ask-ink md:px-8 md:py-6" : ""}`}>
        <h1>{open ? t.loads.questions(open) : t.loads.allGood}</h1>
        {open > 0 ? <Link href="/check" className="btn">{t.loads.answer}</Link> : <Link href="/send" className="btn">{t.ask.toSend}</Link>}
      </section>

      <div className="mt-8 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <nav aria-label={t.nav.loads} className="flex flex-wrap gap-2">
          {TABS.map((x) => (
            <Link key={x} href={link({ show: x })} scroll={false} aria-current={x === tab ? "true" : undefined}
              className={`inline-flex min-h-[44px] items-center gap-2 rounded-lg px-3.5 text-[17px] font-semibold ${x === tab ? "bg-act text-white" : "bg-sheet text-ink ring-1 ring-line ring-inset hover:ring-soft"}`}>
              {{ all: t.loads.all, waits: t.loads.open, ready: t.loads.ready, sent: t.loads.done }[x]}
              <span className={x === tab ? "" : "text-soft"}>{x === "all" ? loads.length : count(x)}</span>
            </Link>
          ))}
        </nav>
        <div className="flex w-full gap-2 sm:w-auto"><form action="/loads" role="search" className="flex min-w-0 flex-1 gap-2">
          {tab !== "all" && <input type="hidden" name="show" value={tab} />}
          <input name="find" defaultValue={typeof q.find === "string" ? q.find : ""} aria-label={t.loads.search} placeholder={t.loads.searchHint} className="field min-w-0 flex-1 sm:w-[310px]" />
          <button className="btn btn-quiet btn-small min-h-[48px]" aria-label={t.loads.search}><Icon name="search" size={20} /></button>
        </form><More lang={lang} items={[may("approve") && { icon: "paper", text: t.papers.link, href: "/papers" }, { icon: "file", text: t.loads.download, href: "/table.xlsx" }]} /></div>
      </div>

      {found.length ? <LoadsTable loads={found.slice(0, most)} lang={lang} /> : <p className="sheet mt-4 px-5 py-8">{t.loads.none} <Link href="/loads" className="link">{t.loads.clear}</Link></p>}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-4">
        <p className="text-soft">{t.loads.count(found.length)}</p>
        {found.length > most && <Link href={link({ most: String(most + 200) })} scroll={false} className="btn btn-quiet">{t.loads.more}</Link>}
      </div>
    </>
  );
}
