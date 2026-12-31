import type { Metadata } from "next";
import Link from "next/link";
import { and, desc, eq, isNull } from "drizzle-orm";
import { showDate } from "@/core/clean";
import { db } from "@/db";
import { imports } from "@/db/schema";
import { listSources } from "@/db/work";
import { FetchAgain } from "@/ui/fetch-again";
import { GiveFile } from "@/ui/give-file";
import { Icon } from "@/ui/icons";
import { PracticeButton } from "@/ui/practice-button";
import { session } from "@/app/session";

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await session()).t.nav.give });
const WAYS = [["paste", "paste", "/give/paste"], ["google", "cloud", "/give/google"], ["folder", "folder", "/settings/folder"], ["program", "program", "/settings/programs?may=give"], ["hand", "hand", "/load/new"]] as const;

export default async function Page() {
  const { t, lang, company } = await session(), base = await db();
  const [ways, open] = await Promise.all([
    listSources(base, company.id),
    base.select({ id: imports.id, name: imports.fileName }).from(imports).where(and(eq(imports.companyId, company.id), isNull(imports.doneAt))).orderBy(desc(imports.id)).limit(5),
  ]);
  const used = ways.filter((w) => w.lastAt);
  return (
    <div>
      <h1>{t.give.title}</h1>
      <p className="lead">{t.give.lead}</p>
      <div className="give">
        <GiveFile lang={lang} />
        <section>
          <h2 className="mb-3.5">{t.give.other}</h2>
          <ul className="ways">
            {WAYS.map(([key, icon, href]) => <li key={key}><Link className="slip" href={href}><Icon name={icon} size={24} /><span><b>{t.give.ways[key][0]}</b><small>{t.give.ways[key][1]}</small></span></Link></li>)}
          </ul>
        </section>
      </div>
      <p className="mt-5 flex flex-wrap items-center gap-x-5">{t.give.practice} <PracticeButton kind="excel" label={t.give.practiceKinds.excel} className="link link-tall" /><PracticeButton kind="pdf" label={t.give.practiceKinds.pdf} className="link link-tall" /><PracticeButton kind="paper" label={t.give.practiceKinds.paper} className="link link-tall" /></p>
      <p className="mt-1 flex flex-wrap items-center gap-x-3">{t.give.start} <Link href="/settings/start" className="link link-tall">{t.give.startGo}</Link></p>
      {used.length + open.length > 0 && (
        <section className="mt-10">
          <h2 className="mb-3.5">{t.give.earlier}</h2>
          <ul className="rows">
            {open.map((f) => <li key={`f${f.id}`}><Link className="row" href={`/give/${f.id}`}><b className="break-all">{f.name}</b><span className="flex items-center gap-3"><span className="tag tag-wait">{t.give.unfinished}</span><span className="link">{t.give.goOn}</span></span></Link></li>)}
            {used.map((w) => (
              <li key={w.id}><div className="row">
                <Link href={`/settings/in/${w.id}`} className="min-w-0 flex-1 basis-[260px] text-ink hover:text-act"><b className="break-words">{w.name}</b><span className="soft small block">{t.set.kind[w.kind]}, {t.set.last(showDate(w.lastAt!.slice(0, 10)))}: {t.give.added(w.added)}, {t.give.known(w.known)}{w.changed > 0 && `, ${t.give.changed(w.changed)}`}</span></Link>
                {w.kind === "sheet" && <FetchAgain id={w.id} lang={lang} small />}
              </div></li>
            ))}
          </ul>
        </section>
      )}
      <p className="soft small mt-8 max-w-[70ch]">{t.give.later}</p>
    </div>
  );
}
