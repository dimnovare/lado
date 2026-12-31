import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { forgetWay } from "@/app/actions";
import { showDate } from "@/core/clean";
import { FIELD_KEYS } from "@/core/fields";
import { db } from "@/db";
import { getSource } from "@/db/work";
import { countryList } from "@/text";
import { FetchAgain } from "@/ui/fetch-again";
import { shownSame } from "@/ui/show";
import { Trash } from "@/ui/trash";
import { WayForm } from "@/ui/way-form";
import { session } from "@/app/session";
import { Trail } from "@/ui/trail";

/** In the order of the main table; what is not used comes last. */
const inOrder = (columns: Record<string, string>) => { const at = (f: string) => { const i = (FIELD_KEYS as readonly string[]).indexOf(f); return i < 0 ? 99 : i; }; return Object.fromEntries(Object.entries(columns).sort((a, b) => at(a[1]) - at(b[1]))); };

const find = async (params: Promise<{ id: string }>) => {
  const id = Number((await params).id);
  const { company } = await session();
  return Number.isSafeInteger(id) ? getSource(await db(), company.id, id) : null;
};
export const generateMetadata = async ({ params }: PageProps<"/settings/in/[id]">): Promise<Metadata> => ({ title: (await find(params))?.name });

export default async function Page({ params }: PageProps<"/settings/in/[id]">) {
  const { t, lang, may } = await session(), way = await find(params);
  if (!way) notFound();
  return (
    <div>
      <Trail lang={lang} path={[[t.menu.set, "/settings"], [t.set.tabs.flow, "/settings"]]} here={way.name} />
      <div className="flex flex-wrap items-start justify-between gap-4"><h1 className="min-w-0 flex-1 break-words">{way.name}</h1>{way.kind !== "program" && may("company") && <Trash lang={lang} name={way.name} label={t.way.forget} sure={t.way.forgetSure} yes={t.way.forgetYes} go={forgetWay.bind(null, way.id)} />}</div>
      <p className="lead">{way.lastAt ? t.way.lead(t.set.kind[way.kind], showDate(way.lastAt.slice(0, 10)), way.added, way.known) : `${t.set.kind[way.kind]}. ${t.way.empty}`}</p>
      <div className="mt-5">
        {way.kind === "sheet" ? <FetchAgain id={way.id} lang={lang} /> : <Link href={way.kind === "program" ? "/settings/programs/help" : way.kind === "paste" ? "/give/paste" : "/give"} className="btn">{way.kind === "program" ? t.way.help : way.kind === "paste" ? t.way.paste : t.way.give}</Link>}
      </div>
      <WayForm id={way.id} lang={lang} program={way.kind === "program"} before={{ name: way.name, same: shownSame(way.same), unit: way.unit ?? "auto", newer: way.newer, columns: inOrder(way.columns) }} countries={countryList(lang)} />
    </div>
  );
}
