import type { Metadata } from "next";
import { TOOLS, WORKS } from "@/core/setup";
import { db } from "@/db";
import { getPrefs } from "@/db/papers";
import { countryList } from "@/text";
import { Tabs } from "@/ui/chrome";
import { StartForm } from "@/ui/start-form";
import { session } from "@/app/session";

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await session()).t.set.tabs.start });

export default async function Page() {
  const { t, lang, company } = await session(), prefs = await getPrefs(await db(), company.id);
  return (
    <>
      <Tabs lang={lang} />
      <h1>{t.start.title(company.name)}</h1>
      <p className="lead">{t.start.lead}</p>
      <StartForm key={company.id} lang={lang} work={WORKS.filter((w) => prefs.work.includes(w))} uses={TOOLS.filter((w) => prefs.uses.includes(w))} countries={countryList(lang)} country={company.country} />
    </>
  );
}
