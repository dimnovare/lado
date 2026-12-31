import type { Metadata } from "next";
import Link from "next/link";
import { setReader } from "@/app/actions";
import { showDate } from "@/core/clean";
import { db } from "@/db";
import { getPrefs } from "@/db/papers";
import { readerInEurope, readerReady, readsFor } from "@/db/reading";
import { isWayBack } from "@/core/find";
import { session } from "@/app/session";
import { Trail } from "@/ui/trail";

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await session()).t.reader.title });

/** The only page that names the company the papers go to. It is off until someone reads this and agrees. */
export default async function Page({ searchParams }: PageProps<"/settings/reader">) {
  const { t, lang, company, may } = await session(), back = isWayBack((await searchParams).back), x = t.reader, prefs = await getPrefs(await db(), company.id), ready = readerReady(), on = prefs.reader && ready;
  return (
    <div>
      <Trail lang={lang} path={[[t.menu.set, "/settings"], [t.set.tabs.flow, "/settings"]]} here={x.title} up={back ?? undefined} />
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2"><h1>{x.title}</h1><span className={`tag ${on ? "tag-ok" : "tag-off"}`}>{on ? x.on : ready ? x.off : x.notReady}</span></div>
      <p className="lead">{x.lead}</p>
      <dl className="note mt-8">
        {x.points.map(([name, says]) => <div key={name} className="cell cell-6 cell-wide px-5! py-4!"><dt className="text-[20px] font-bold">{name}</dt><dd className="mt-1">{says.replace("{n}", String(readsFor(company)))}</dd></div>)}
      </dl>
      <p className="mt-6 max-w-[72ch]">{readerInEurope() ? x.europe : x.world}</p>
      <p className="mt-3 max-w-[72ch]">{x.people}</p>
      {ready && !may("company") && !on ? <p className="calm-note mt-7">{x.owner}</p> : ready ? (
        <form action={setReader.bind(null, !on, back)} className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-3">
          {back && !on && <p className="basis-full font-semibold">{x.for}</p>}
          <button className={on ? "btn btn-quiet" : "btn"}>{on ? x.turnOff : x.turnOn}</button>
          {on && prefs.readerSince && <p className="soft">{x.since(showDate(prefs.readerSince.slice(0, 10)))}</p>}
        </form>
      ) : <div className="sheet mt-7 px-5 py-5 md:px-6"><h2 className="text-[21px]">{x.key}</h2><p className="mt-1.5">{x.keyText}</p></div>}
      <p className="soft mt-6 max-w-[72ch]">{x.without}</p>
    </div>
  );
}
