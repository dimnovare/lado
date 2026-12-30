import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { session } from "@/app/session";
import { showDate } from "@/core/clean";
import { db } from "@/db";
import { listBin } from "@/db/bin";
import { Icon } from "@/ui/icons";
import { BackButton } from "@/ui/bin-button";

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await session()).t.bin.title });

export default async function Page() {
  const { t, lang, company, may } = await session(), x = t.bin;
  if (!may("loads") && !may("approve")) redirect("/no-right");
  const list = await listBin(await db(), company.id, [...(may("loads") ? (["paper"] as const) : []), ...(may("approve") ? (["invoice"] as const) : [])]);
  return (
    <div className="mx-auto max-w-[900px]">
      <h1>{x.title}</h1><p className="lead">{x.lead}</p>
      {list.length ? <ul className="rows mt-8">{list.map((b) => <li key={b.id}><div className="row"><Icon name={b.what === "paper" ? "paper" : "money"} size={24} className="text-act" /><span className="min-w-0 flex-1 basis-[240px]"><b className="font-semibold break-words">{b.name}</b><span className="soft small block break-words">{x.by(x.what[b.what], showDate(b.at.slice(0, 10)), b.who)}</span></span><BackButton id={b.id} name={b.name} lang={lang} /></div></li>)}</ul> : <p className="sheet mt-8 px-5 py-7">{x.none}</p>}
    </div>
  );
}
