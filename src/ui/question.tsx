"use client";

import Link from "next/link";
import { useId, useState, useTransition } from "react";
import { answer, keepValue } from "@/app/actions";
import { isWeight, type FieldKey } from "@/core/fields";
import { LANGS, type Lang } from "@/text";

type Props = {
  id: number; field: FieldKey; lang: Lang; skip: string; hint: string; keep: string | null; known: string[];
  suggestion: { value: string; shown: string; because: string } | null; choices: [string, string][] | null;
  /** What the answer usually follows from: "always, when the material is this". */
  always: { field: FieldKey; value: string; label: string } | null;
};

export function Question({ id, field, lang, skip, hint, keep, known, suggestion, choices, always }: Props) {
  const t = LANGS[lang].ask, uid = useId();
  const [bad, setBad] = useState(false), [rule, setRule] = useState(false), [busy, start] = useTransition();
  const send = (value: string) => {
    const form = new FormData();
    form.set("id", String(id)); form.set("field", field); form.set("value", value);
    if (rule && always) { form.set("by", always.field); form.set("when", always.value); }
    start(async () => { const r = await answer(null, form); setBad(!!r?.bad.length); });
  };
  const input = `field text-[20px] ${bad ? "is-bad" : ""}`;
  return (
    <div className="mt-6">
      {(suggestion || keep) && (
        <div className="mb-7">
          <div className="flex flex-wrap gap-3">
            {suggestion && <button type="button" disabled={busy} onClick={() => send(suggestion.value)} className="btn min-h-[60px] text-[22px]">{suggestion.shown}</button>}
            {keep && <button type="button" disabled={busy} onClick={() => start(() => keepValue(id, field))} className="btn min-h-[60px] bg-sheet text-act hover:bg-tint">{keep}</button>}
          </div>
          {suggestion?.because && <p className="mt-3">{suggestion.because}</p>}
        </div>
      )}
      <form onSubmit={(e) => { e.preventDefault(); send(String(new FormData(e.currentTarget).get("value") ?? "")); }}>
        <label htmlFor={uid} className="font-semibold">{suggestion || keep ? t.own : t.ownOnly}</label>
        <div className="mt-2 flex flex-wrap gap-3">
          {choices ? (
            <select id={uid} name="value" defaultValue="" className={`${input} min-w-0 flex-1 basis-[220px]`} aria-invalid={bad} aria-describedby={`${uid}h`}>
              <option value="" disabled>{t.choose}</option>
              {choices.map(([v, name]) => <option key={v} value={v}>{name}</option>)}
            </select>
          ) : (
            <input id={uid} name="value" list={known.length ? `${uid}l` : undefined} autoComplete="off" autoFocus={!suggestion && !keep} inputMode={isWeight(field) ? "decimal" : undefined}
              className={`${input} min-w-0 flex-1 basis-[220px]`} aria-invalid={bad} aria-describedby={`${uid}h`} onChange={() => bad && setBad(false)} />
          )}
          {known.length > 0 && <datalist id={`${uid}l`}>{known.map((v) => <option key={v} value={v} />)}</datalist>}
          <button disabled={busy} className={`btn ${suggestion || keep ? "bg-sheet text-act hover:bg-tint" : ""}`}>{t.save}</button>
        </div>
        <p id={`${uid}h`} role={bad ? "alert" : undefined} className={`mt-2 ${bad ? "font-semibold" : ""}`}>{bad && `${t.bad} `}{hint}</p>
      </form>
      {always && <label className="mt-4 flex min-h-[44px] cursor-pointer items-center gap-3"><input type="checkbox" checked={rule} onChange={(e) => setRule(e.target.checked)} className="size-[22px] flex-none accent-act" /><span>{always.label}</span></label>}
      <Link href={skip} className="link link-tall mt-3">{t.skip}</Link>
    </div>
  );
}
