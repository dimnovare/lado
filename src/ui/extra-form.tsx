"use client";

import { saveForPapers } from "@/app/actions";
import { BASEL, RECOVERIES, type Extra, type ExtraKey } from "@/core/forms";
import { LANGS, type Lang } from "@/text";
import { Icon } from "./icons";
import { SaysSaved, useSelfSave } from "./self-save";

export const PrintButton = ({ label }: { label: string }) => <button type="button" className="btn" onClick={() => window.print()}><Icon name="print" size={20} />{label}</button>;

const LISTS: Partial<Record<ExtraKey, string[]>> = { basel: BASEL, recovery: RECOVERIES };
export function ExtraForm({ id, lang, extra, keys }: { id: number; lang: Lang; extra: Extra; keys: ExtraKey[] }) {
  const t = LANGS[lang].forms, first = Object.fromEntries(keys.map((k) => [k, extra[k] ?? ""])) as Record<ExtraKey, string>;
  const { v, set, says, keep, form } = useSelfSave(first, async (_, all) => { await saveForPapers(id, { ...extra, ...all }); return []; });
  return (
    <form className="sheet px-5 py-5" {...form}>
      <h2 className="text-[21px]">{t.more}</h2>
      <div className="mt-3 grid gap-3.5 max-xl:sm:grid-cols-2">
        {keys.map((k) => (
          <div key={k}>
            <label htmlFor={`x-${k}`} className="font-semibold">{t.extra[k]}</label>
            <input id={`x-${k}`} name={k} value={v[k]} onChange={(e) => set({ [k]: e.target.value })} list={LISTS[k] ? `x-${k}-l` : undefined} autoComplete="off" className="field mt-1" aria-describedby={t.hint[k] ? `x-${k}-n` : undefined} />
            {LISTS[k] && <datalist id={`x-${k}-l`}>{LISTS[k].map((o) => <option key={o} value={o} />)}</datalist>}
            {t.hint[k] && <p id={`x-${k}-n`} className="soft small mt-0.5">{t.hint[k]}</p>}
          </div>
        ))}
      </div>
      <SaysSaved says={says} keep={keep} lang={lang} />
      <p className="soft small mt-2">{t.moreLead}</p>
    </form>
  );
}
