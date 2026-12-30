import type { Metadata } from "next";
import { emptyCard, partyKey } from "@/core/cards";
import { db } from "@/db";
import { listParties } from "@/db/work";
import { Tabs } from "@/ui/chrome";
import { Firm } from "@/ui/firm";
import { GiveFile } from "@/ui/give-file";
import { PracticeButton } from "@/ui/practice-button";
import { companyLoads, session } from "@/app/session";

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await session()).t.firms.title });

export default async function Page() {
  const [{ t, lang, company }, loads] = await Promise.all([session(), companyLoads()]);
  const all = await listParties(await db(), company.id, loads), key = partyKey(company.name);
  const you = all.find((p) => p.key === key) ?? { key, name: company.name, card: emptyCard(), loads: 0, lacks: [] };
  return (
    <>
      <Tabs lang={lang} />
      <h1>{t.firms.title}</h1>
      <p className="lead">{t.firms.lead}</p>
      <section className="mt-7 flex flex-wrap items-center justify-between gap-x-10 gap-y-4 rounded-[6px] bg-tint px-5 py-5 md:px-7">
        <div className="min-w-0 flex-1 basis-[320px]"><h2 className="text-[21px]">{t.firms.listTitle}</h2><p className="mt-1">{t.firms.listLead}</p></div>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2"><GiveFile lang={lang} what="companies" small={t.give.choose} /><PracticeButton kind="companies" label={t.firms.practice} className="link link-tall" /></div>
      </section>
      <ul className="rows mt-6">
        {[you, ...all.filter((p) => p.key !== key)].map((p) => <li key={p.key}><Firm name={p.name} card={p.card} loads={p.loads} lacks={p.lacks.length} you={p.key === key} lang={lang} /></li>)}
      </ul>
      {!loads.length && <p className="soft mt-5">{t.firms.empty}</p>}
    </>
  );
}
