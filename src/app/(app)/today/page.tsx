import type { Metadata } from "next";
import Link from "next/link";
import { companyLoads, openPapers, session } from "@/app/session";
import { PLACES } from "@/core/board";
import { showKg } from "@/core/clean";
import { sayMoney } from "@/core/money";
import { db } from "@/db";
import { things, type Thing } from "@/db/today";
import type { IconName } from "@/ui/icon-paths";
import { Icon } from "@/ui/icons";
import { monthName } from "@/ui/money-words";
import { PracticeButton } from "@/ui/practice-button";

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await session()).t.menu.today });
const GO: Record<Thing["key"], [string, IconName]> = { questions: ["/check", "ask"], papers: ["/papers", "paper"], invoices: ["/money", "money"], late: ["/money/out?show=late", "clock"], pay: ["/money/bank", "bank"], bank: ["/money/bank", "bank"], bill: ["/money/out", "money"], trucks: ["/trucks", "truck"], back: ["/trucks#paper", "copy"], weights: ["/trucks#off", "scales"], deals: ["/deals", "deal"], send: ["/send", "send"], month: ["/money/books", "book"], full: ["/stock", "scales"] };

export default async function Page() {
  const [{ t, lang, company, prefs, may }, loads, papers] = await Promise.all([session(), companyLoads(), openPapers()]), x = t.today;
  const now = await things(await db(), company, loads, papers.length, { parts: prefs.parts, loads: may("loads"), approve: may("approve"), money: may("money") });
  if (!loads.length && !papers.length && !now.list.length) return <section className="mx-auto max-w-[640px] py-6 md:py-14"><h1>{x.begin}</h1><p className="mt-4 text-[20px]">{x.beginText}</p><div className="mt-8 flex flex-wrap gap-3"><Link href="/give" className="btn">{t.nav.give}</Link><PracticeButton label={t.loads.example} /></div></section>;
  const money = (n: number) => sayMoney(n, lang);
  const says = (o: Thing) => {
    switch (o.key) {
      case "invoices": return x.invoices(o.n, o.differ, o.more ? money(o.more) : null);
      case "late": return x.late(o.n, money(o.sum)); case "pay": return x.pay(o.n, money(o.sum)); case "bill": return x.bill(o.n, o.loads);
      case "trucks": return x.trucks(o.n, o.days); case "back": return x.back(o.n, o.days); case "weights": return x.weights(o.n, o.less ? showKg(o.less) : null); case "month": return x.month(o.n, monthName(o.month, lang)); case "full": return x.full(o.n, o.place);
      default: return x[o.key](o.n);
    }
  };
  const Jobs = ({ list, first }: { list: Thing[]; first: boolean }) => <ul className="rows">{list.map((o, i) => { const [title, text, button] = says(o), [href, icon] = GO[o.key]; return <li key={`${o.key}${i}`}><div className="row job"><span className={`job-i ${first ? "is-ask" : ""}`}><Icon name={icon} /></span><span className="job-t"><b className="font-semibold">{title}</b><span className="soft">{text}</span></span><Link href={o.key === "month" ? `${href}?month=${o.month}` : href} className={`btn btn-small ${first ? "" : "btn-quiet"}`} aria-label={`${button}: ${title}`}>{button}</Link></div></li>; })}</ul>;
  const first = now.list.filter((o) => o.first), then = now.list.filter((o) => !o.first);
  return (
    <>
      <h1>{x.title(now.list.length)}</h1><p className="lead">{now.list.length ? x.lead : x.calm}</p>
      <div className="mt-8 grid items-start gap-x-8 gap-y-10 lg:grid-cols-[1.9fr_1fr]">
        <div className="grid min-w-0 gap-8">{first.length > 0 && <section><h2 className="mb-3">{x.first}</h2><Jobs list={first} first /></section>}{then.length > 0 && <section><h2 className="mb-3">{x.then}</h2><Jobs list={then} first={false} /></section>}
          {!now.list.length && <p><Link href="/give" className="btn">{t.nav.give}</Link></p>}</div>
        <aside className="grid gap-6">
          <section className="sheet px-6 pt-5 pb-3"><h2>{x.alone}</h2><p className="soft">{x.since}</p>{now.done.length ? <dl className="alone mt-3">{now.done.map((d) => <div key={d.key}><dt>{x.done[d.key]}</dt><dd>{d.n}</dd></div>)}</dl> : <p className="mt-3 mb-3">{x.nothing}</p>}</section>
          {prefs.parts.includes("trucks") && PLACES.some((p) => now.places[p]) && <section className="sheet px-6 pt-5 pb-3"><h2><Link href="/trucks" className="link link-tall">{t.trucks.title}</Link></h2><dl className="alone mt-3">{PLACES.map((p) => <div key={p}><dt>{t.trucks.place[p]}</dt><dd>{now.places[p]}</dd></div>)}</dl></section>}
        </aside>
      </div>
    </>
  );
}
