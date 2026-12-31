"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { LANGS, type Lang } from "@/text";
import { Icon } from "./icons";

/** Finds in the list under it while somebody types. No button is needed; the address keeps the words, so that going back brings the same list. */
/** at: the page that shows what is found, when it is not this one. */
export function FindBox({ lang, hint, name, className = "", at }: { lang: Lang; hint: string; name: string; className?: string; at?: string }) {
  const t = LANGS[lang].find, here = usePathname(), path = at?.split("?")[0] ?? here, said = useSearchParams(), router = useRouter(), there = said.get("find") ?? "", [q, setQ] = useState(there), sent = useRef(there), [busy, start] = useTransition(), wait = useRef<ReturnType<typeof setTimeout>>(undefined), field = useRef<HTMLInputElement>(null);
  // The address was changed by something else, for example by "show all".
  useEffect(() => { if (there !== sent.current) { sent.current = there; setQ(there); } }, [there]);
  useEffect(() => () => clearTimeout(wait.current), []);
  // The page changed under the typing hand: the hand stays in the field.
  useEffect(() => { const el = field.current; if (at && el?.value) { el.focus({ preventScroll: true }); el.setSelectionRange(el.value.length, el.value.length); } }, [at]);
  const look = (words: string) => {
    clearTimeout(wait.current);
    if (words.trim() === sent.current) return;
    sent.current = words.trim();
    const to = new URLSearchParams(at?.includes("?") ? at.split("?")[1] : at ? "" : said); to.delete("most");
    if (words.trim()) to.set("find", words.trim()); else to.delete("find");
    start(() => router.replace(to.size ? `${path}?${to}` : path, { scroll: false }));
  };
  const type = (v: string) => { setQ(v); clearTimeout(wait.current); wait.current = setTimeout(() => look(v), 260); };
  return (
    <form role="search" className={`find-box ${busy ? "is-looking" : ""} ${className}`} onSubmit={(e) => { e.preventDefault(); look(q); }}>
      <Icon name="search" size={21} />
      <input ref={field} name="find" type="search" value={q} onChange={(e) => type(e.target.value)} aria-label={name} placeholder={hint} autoComplete="off" spellCheck={false} maxLength={100} enterKeyHint="search" />
      {q && <button type="button" className="finder-x" aria-label={t.clear} onClick={() => { setQ(""); look(""); field.current?.focus(); }}><Icon name="close" size={18} /></button>}
    </form>
  );
}
/** Nothing fits: says what was looked for, offers the nearest real word and the way back to everything. */
export function NothingFound({ lang, typed, near, all, children }: { lang: Lang; typed: string; near: string | null; all: string; children?: React.ReactNode }) {
  const t = LANGS[lang].find, path = usePathname(), said = useSearchParams(), router = useRouter();
  const go = () => { const to = new URLSearchParams(said); to.set("find", near!); router.replace(`${path}?${to}`, { scroll: false }); };
  return (
    <div className="sheet mt-4 px-6 py-8">
      <p className="text-[20px] font-semibold">{typed ? t.nothing(typed) : LANGS[lang].loads.none}</p>
      {typed && <p className="soft mt-1">{near ? "" : t.nothingText}</p>}
      <p className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2">{near && <button type="button" className="btn btn-small" onClick={go}>{t.mean(near)}</button>}<button type="button" className="btn btn-quiet btn-small" onClick={() => router.replace(all, { scroll: false })}>{t.showAll}</button>{children}</p>
    </div>
  );
}
