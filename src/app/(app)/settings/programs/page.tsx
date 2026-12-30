import type { Metadata } from "next";
import { db } from "@/db";
import { listKeys, MAYS } from "@/db/keys";
import { Tabs } from "@/ui/chrome";
import { KeysPanel } from "@/ui/keys-panel";
import { session } from "@/app/session";

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await session()).t.keys.title });

export default async function Page({ searchParams }: PageProps<"/settings/programs">) {
  const [{ t, lang, company }, q] = await Promise.all([session(), searchParams]), first = MAYS.find((m) => m === q.may);
  return (
    <>
      <Tabs lang={lang} />
      <div className="max-w-[900px]">
        <h1>{t.keys.title}</h1>
        <p className="lead">{t.keys.lead}</p>
        <KeysPanel key={`${company.id} ${first}`} keys={await listKeys(await db(), company.id)} lang={lang} first={first} />
        <section className="mt-12 border-t border-line pt-8">
          <h2>{t.assist.title}</h2>
          <p className="mt-2 max-w-[68ch]">{t.assist.lead}</p>
          <p className="mt-2 max-w-[68ch]">{t.assist.can}</p>
          <p className="soft mt-2 max-w-[68ch]">{t.assist.local}</p>
        </section>
      </div>
    </>
  );
}
