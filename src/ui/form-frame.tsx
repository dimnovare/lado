import Link from "next/link";
import type { Extra, ExtraKey } from "@/core/forms";
import { LANGS, type Lang } from "@/text";
import { ExtraForm, PrintButton } from "./extra-form";
import { Trail } from "./trail";

/** The sheet, and beside it what only the papers want to know. */
export function FormFrame({ id, lang, route, title, gaps, extra, keys, warn, children }: { id: number; lang: Lang; route: string; title: string; gaps: number; extra: Extra; keys: ExtraKey[]; warn: string[]; children: React.ReactNode }) {
  const t = LANGS[lang], f = t.forms;
  return (
    <>
      <div className="no-print">
        <Trail lang={lang} path={[[t.menu.loads, "/loads"], [route, `/load/${id}`]]} here={title} />
        <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3"><h1>{title}</h1><PrintButton label={f.print} /></div>
        <p className="lead">{f.lead}</p>
        {warn.map((w) => <p key={w} role="note" className="mt-4 max-w-[80ch] rounded-[6px] bg-ask px-4 py-3 font-semibold text-ask-ink">{w}</p>)}
      </div>
      <div className="mt-7 grid items-start gap-8 xl:grid-cols-[minmax(0,860px)_minmax(0,1fr)]">
        <article className="a4" lang="en">{children}</article>
        <aside className="no-print grid gap-5 max-xl:order-first">
          <ExtraForm id={id} lang={lang} extra={extra} keys={keys} />
          <div className="soft"><p>{gaps > 0 && <><b className="text-ink">{f.gaps(gaps)}.</b> <Link href="/settings/companies" className="link">{f.company}</Link>. </>}{f.note}</p></div>
        </aside>
      </div>
    </>
  );
}
