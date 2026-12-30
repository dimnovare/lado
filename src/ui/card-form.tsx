"use client";

import Link from "next/link";
import { useId, useState, useTransition } from "react";
import { lookUp, saveCompany } from "@/app/actions";
import type { CardKey } from "@/core/cards";
import type { Firm } from "@/core/registry";
import { LANGS, type Lang } from "@/text";
import { SaysSaved, useSelfSave } from "./self-save";

const WIDE: Record<CardKey, string> = { code: "cell-5", address: "cell-7", contact: "cell-12", phone: "cell-5", email: "cell-7" };
const TYPE: Record<CardKey, { type?: string; inputMode?: "tel" | "email" }> = { code: {}, address: {}, contact: {}, phone: { type: "tel", inputMode: "tel" }, email: { type: "text", inputMode: "email" } };

/** What is known about one company. In a question at least one place has to be filled in and a button answers it; in the list the card saves itself and anything can also be emptied. */
export function CardForm({ name, keys, values, lang, question, skip }: { name: string; keys: CardKey[]; values: Partial<Record<CardKey, string>>; lang: Lang; question?: boolean; skip?: string }) {
  const t = LANGS[lang], f = t.firms, uid = useId();
  const own = useSelfSave(Object.fromEntries(keys.map((k) => [k, values[k] ?? ""])) as Record<CardKey, string>, (some) => saveCompany(name, some), { off: question });
  const { v: typed } = own, [no, setNo] = useState<CardKey[]>([]), [empty, setEmpty] = useState(false), bad: string[] = question ? no : own.bad;
  const [found, setFound] = useState<Firm[] | "none" | "fail" | null>(null), [busy, start] = useTransition(), [looking, look] = useTransition();
  const set = (some: Partial<Record<CardKey, string>>, now = false) => { own.set(some, now && !question); setNo(no.filter((k) => !(k in some))); setEmpty(false); };
  const take = (firm: Firm) => { set(Object.fromEntries((["code", "address"] as const).filter((k) => keys.includes(k)).map((k) => [k, firm[k]])), true); setFound(null); };
  return (
    <form {...own.form} onBlur={question ? undefined : own.form.onBlur} onSubmit={(e) => {
      if (!question) return own.form.onSubmit(e);
      e.preventDefault();
      const el = e.currentTarget, said = Object.fromEntries(keys.map((k) => [k, typed[k] ?? ""]));
      if (!Object.values(said).some((v) => v.trim())) { setEmpty(true); el.querySelector("input")?.focus(); return; }
      start(async () => { const r = await saveCompany(name, said, true); setNo(r); if (r.length) el.querySelector<HTMLElement>(`[name="${r[0]}"]`)?.focus(); });
    }}>
      <div className="note">
        {keys.map((k, i) => {
          const wrong = bad.includes(k);
          return (
            <div key={k} className={`cell ${keys.length === 1 || (i === keys.length - 1 && WIDE[k] === "cell-5") ? "cell-12" : WIDE[k]} ${wrong ? "is-bad" : ""}`}>
              <label htmlFor={`${uid}${k}`}>{t.card[k]}</label>
              <input id={`${uid}${k}`} name={k} value={typed[k] ?? ""} maxLength={200} autoComplete="off" {...TYPE[k]} aria-invalid={wrong} aria-describedby={wrong ? `${uid}${k}n` : undefined} onChange={(e) => set({ [k]: e.target.value })} />
              {wrong && <p id={`${uid}${k}n`} className="cell-says">{f.hint[k] || t.ask.bad}</p>}
            </div>
          );
        })}
      </div>
      {found && (
        <div className="mt-4" role="status">
          {found === "none" || found === "fail" ? <p>{found === "none" ? f.lookNone : f.lookFail}</p> : (
            <>
              <p className="font-semibold">{f.lookPick}</p>
              <ul className="rows mt-2">{found.map((x) => <li key={x.country + x.code}><button type="button" className="row w-full text-left hover:bg-tint" onClick={() => take(x)}><span><b>{x.name}</b><span className="soft small block">{x.code}, {x.address}</span></span></button></li>)}</ul>
            </>
          )}
        </div>
      )}
      {question ? <p role="alert" className={empty || bad.length ? "mt-3 font-semibold" : ""}>{empty ? f.empty1 : bad.length ? f.bad : ""}</p> : <SaysSaved says={own.says} keep={own.keep} lang={lang} wrong={f.bad} />}
      <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2.5">
        {question && <button className="btn" disabled={busy}>{f.save}</button>}
        {keys.includes("code") && <button type="button" className="btn btn-quiet" disabled={looking} onClick={() => look(async () => { const r = await lookUp(name); setFound(r === null ? "fail" : r.length ? r : "none"); })}>{looking ? f.looking : f.look}</button>}
        {skip && <Link href={skip} className="link link-tall">{t.ask.skip}</Link>}
      </div>
      {keys.includes("code") && <p className="small mt-3 max-w-[62ch]">{f.lookNote}</p>}
    </form>
  );
}
