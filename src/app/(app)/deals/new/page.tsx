import type { Metadata } from "next";
import { room } from "@/app/ask";
import { session } from "@/app/session";
import { db } from "@/db";
import { getDeal } from "@/db/deals";
import { listLoads } from "@/db/work";
import { countryList } from "@/text";
import { knownFor, typedDeal } from "@/ui/deal-bits";
import { DealForm } from "@/ui/deal-form";

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await session()).t.deals.add });
export default async function Page({ searchParams }: PageProps<"/deals/new">) {
  const { t, lang, company } = await room("deals", "loads"), base = await db(), like = Number((await searchParams).like) || 0, [loads, from] = await Promise.all([listLoads(base, company.id), like ? getDeal(base, company.id, like) : null]);
  return <div className="mx-auto max-w-[980px]"><h1 className="mb-7">{t.deals.add}</h1><DealForm id={0} first={typedDeal(from, true)} known={knownFor(loads)} countries={countryList(lang)} lang={lang} can /></div>;
}
