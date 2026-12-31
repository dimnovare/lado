import type { Metadata } from "next";
import { room } from "@/app/ask";
import { session } from "@/app/session";
import { db } from "@/db";
import { getDeal } from "@/db/deals";
import { listLoads } from "@/db/work";
import { countryList } from "@/text";
import { knownFor, typedDeal } from "@/ui/deal-bits";
import { DealForm } from "@/ui/deal-form";
import { Trail } from "@/ui/trail";

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await session()).t.deals.add });
export default async function Page({ searchParams }: PageProps<"/deals/new">) {
  const { t, lang, company } = await room("deals", "loads"), base = await db(), like = Number((await searchParams).like) || 0, [loads, from] = await Promise.all([listLoads(base, company.id), like ? getDeal(base, company.id, like) : null]);
  return <div><Trail lang={lang} path={[[t.menu.deals, "/deals"]]} here={t.deals.add} /><h1 className="mb-7">{t.deals.add}</h1><DealForm id={0} first={typedDeal(from, true)} known={knownFor(loads)} countries={countryList(lang)} lang={lang} can /></div>;
}
