import type { Metadata } from "next";
import { emptyCard, partyKey } from "@/core/cards";
import { db } from "@/db";
import { listParties } from "@/db/work";
import { finds, nearest } from "@/core/find";
import { FindBox, NothingFound } from "@/ui/find-box";
import { Firm } from "@/ui/firm";
import { GiveFile } from "@/ui/give-file";
import { PracticeButton } from "@/ui/practice-button";
import { companyLoads, session } from "@/app/session";

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await session()).t.firms.title });

export default async function Page({ searchParams }: PageProps<"/settings/companies">) {
  const [{ t, lang, company }, loads, q] = await Promise.all([session(), companyLoads(), searchParams]);
  const all = await listParties(await db(), company.id, loads), key = partyKey(company.name);
  const you = all.find((p) => p.key === key) ?? { key, name: company.name, card: emptyCard(), loads: 0, lacks: [] };
  const find = typeof q.find === "string" ? q.find.slice(0, 100) : "", fits = finds(find), rows = [you, ...all.filter((p) => p.key !== key)], list = rows.filter((p) => fits(p.name, p.card.code, p.card.address, p.card.contact, p.card.email)), bare = rows.filter((p) => p.lacks.length).length;
  return (
    <>
      <h1>{t.firms.title}</h1>
      <p className="lead">{t.firms.lead}</p>
      <section className="mt-7 flex flex-wrap items-center justify-between gap-x-10 gap-y-4 rounded-(--r-big) bg-tint px-5 py-5 md:px-7">
        <div className="min-w-0 flex-1 basis-[320px]"><h2 className="text-[21px]">{t.firms.listTitle}</h2><p className="mt-1">{t.firms.listLead}</p></div>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2"><GiveFile lang={lang} what="companies" small={t.give.choose} /><PracticeButton kind="companies" label={t.firms.practice} className="link link-tall" /></div>
      </section>
      {rows.length > 1 && <div className="list-head"><p className="soft">{t.firms.count(rows.length, bare)}</p><FindBox lang={lang} name={t.money.find} hint={t.firms.findHint} /></div>}
      {list.length ? <ul className="rows">
        {list.map((p) => <li key={`${p.key}${find && list.length === 1}`}><Firm name={p.name} card={p.card} loads={p.loads} lacks={p.lacks.length} you={p.key === key} open={!!find && list.length === 1} lang={lang} /></li>)}
      </ul> : <NothingFound lang={lang} typed={find} near={nearest(find, rows.map((p) => p.name))} all="/settings/companies" />}
      {!loads.length && <p className="soft mt-5">{t.firms.empty}</p>}
    </>
  );
}
