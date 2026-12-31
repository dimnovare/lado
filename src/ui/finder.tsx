"use client";

import Link from "next/link";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import type { Found, Group } from "@/app/api/find/route";
import { finds, marks, stillFits } from "@/core/find";
import { LANGS, type Lang } from "@/text";
import { Icon, type IconName } from "./icons";

export type Go = { href: string; name: string; icon: IconName; first?: boolean };
const SIGN: Record<Group["key"], IconName> = { loads: "loads", papers: "paper", firms: "company", money: "money", deals: "deal" };
export const Marked = ({ text, q }: { text: string; q: string }) => (q.trim() ? marks(text, q).map((m, i) => (m.on ? <b key={i} className="found">{m.text}</b> : m.text)) : text);

/** One window that finds everything: Ctrl and K, or the sign in the header. It looks while somebody types. */
export function Finder({ lang, go }: { lang: Lang; go: Go[] }) {
  const t = LANGS[lang].find, box = useRef<HTMLDialogElement>(null), id = useId(), [q, setQ] = useState(""), [got, setGot] = useState<{ q: string; found: Found | "failed" } | null>(null), [at, setAt] = useState(0), [again, setAgain] = useState(0), [open, setOpen] = useState(false);
  const typed = q.trim();
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement, writes = /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName);
      if (((e.ctrlKey || e.metaKey) && !e.altKey && e.code === "KeyK") || (e.key === "/" && !writes && !e.ctrlKey && !e.metaKey)) { e.preventDefault(); if (!box.current?.open) { box.current?.showModal(); setOpen(true); } }
    };
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  }, []);
  useEffect(() => {
    if (!open || !typed) return;
    const stop = new AbortController(), wait = setTimeout(async () => {
      try {
        const res = await fetch(`/api/find?q=${encodeURIComponent(typed)}`, { signal: stop.signal });
        if (!res.ok || !res.headers.get("content-type")?.includes("json")) throw new Error("no answer");
        setGot({ q: typed, found: (await res.json()) as Found }); setAt(0);
      } catch { if (!stop.signal.aborted) setGot({ q: typed, found: "failed" }); }
    }, 180);
    return () => { clearTimeout(wait); stop.abort(); };
  }, [typed, open, again]);

  const shut = () => box.current?.close(), fits = finds(typed), places = typed ? go.filter((g) => fits(g.name)).slice(0, 4) : go.filter((g) => g.first);
  const found = got && typed && got.found !== "failed" ? got.found : null, looking = !!typed && got?.q !== typed, failed = !!typed && !looking && got?.found === "failed";
  const groups = !found ? [] : looking ? stillFits(found.groups, typed) : found.groups;
  const hits = [...groups.flatMap((g) => [...g.hits.map((h) => ({ ...h, group: t.groups[g.key], icon: SIGN[g.key], more: false })), ...(g.all ? [{ href: g.all, title: t.every(g.n), line: "", group: t.groups[g.key], icon: "search" as IconName, more: true }] : [])]), ...places.map((p) => ({ href: p.href, title: p.name, line: "", group: typed ? t.groups.go : t.groups.start, icon: p.icon, more: false }))];
  const on = Math.min(at, hits.length - 1), nothing = !!found && !looking && !hits.length;
  // The window keeps its height until the answer is here, so it does not shrink and grow with every letter.
  const list = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { if (!looking && list.current) list.current.style.setProperty("--was", `${list.current.offsetHeight}px`); });
  const keys = (e: React.KeyboardEvent) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (step && hits.length) { e.preventDefault(); const to = (on + step + hits.length) % hits.length; setAt(to); document.getElementById(`${id}-${to}`)?.scrollIntoView({ block: "nearest" }); }
    if (e.key === "Enter") { e.preventDefault(); if (!looking) document.getElementById(`${id}-${on}`)?.click(); }
  };
  const meant = (word: string) => { setQ(word); box.current?.querySelector("input")?.focus(); };
  return (
    <>
      <button type="button" className="dots finder-go" aria-label={t.open} data-hint={`${t.open}, Ctrl K`} onClick={() => { box.current?.showModal(); setOpen(true); }}><Icon name="search" size={22} /></button>
      <dialog ref={box} className="finder" aria-label={t.all} onClose={() => { setOpen(false); setQ(""); setGot(null); setAt(0); }} onClick={(e) => { if (e.target === box.current) shut(); }}>
        <div className="finder-in">
          <div className={`finder-q ${looking ? "is-looking" : ""}`}><Icon name="search" size={24} />
            <input autoFocus value={q} onChange={(e) => { setQ(e.target.value); setAt(0); }} onKeyDown={keys} placeholder={t.hint} aria-label={t.all} role="combobox" aria-expanded={hits.length > 0} aria-controls={`${id}-list`} aria-activedescendant={hits.length ? `${id}-${on}` : undefined} autoComplete="off" autoCorrect="off" spellCheck={false} maxLength={100} enterKeyHint="go" />
            <button type="button" className="finder-x" onClick={() => (q ? meant("") : shut())} aria-label={q ? t.clear : t.close}><Icon name="close" size={20} /></button>
          </div>
          <div ref={list} className="finder-list" id={`${id}-list`} role="listbox" aria-label={t.all} data-looks={looking || undefined}>
            {hits.map((h, i) => (
              <div key={`${h.group} ${h.href} ${h.title}`} role="presentation">
                {h.group !== hits[i - 1]?.group && <p className="finder-head" role="presentation">{h.group}</p>}
                <Link id={`${id}-${i}`} role="option" aria-selected={i === on} tabIndex={-1} href={h.href} prefetch={false} className={`finder-hit ${h.more ? "is-more" : ""}`} onClick={shut} onMouseMove={() => i !== on && setAt(i)}><Icon name={h.icon} size={22} /><span className="min-w-0"><span className="block break-words"><Marked text={h.title} q={h.more ? "" : typed} /></span>{h.line && <small><Marked text={h.line} q={typed} /></small>}</span>{i === on && <kbd aria-hidden="true">Enter</kbd>}</Link>
              </div>
            ))}
            {looking && <p className="finder-wait" role="presentation">{hits.length ? t.more : t.looking}</p>}
            {nothing && <div className="finder-none"><p><b>{t.nothing(typed)}</b></p>{found.near ? <p className="mt-3"><button type="button" className="btn btn-quiet btn-small" onClick={() => meant(found.near!)}>{t.mean(found.near)}</button></p> : <p className="soft mt-1">{t.nothingText}</p>}</div>}
            {failed && <div className="finder-none"><p><b>{t.failed}</b></p><p className="mt-3"><button type="button" className="btn btn-quiet btn-small" onClick={() => { setGot(null); setAgain((n) => n + 1); }}>{LANGS[lang].retry}</button></p></div>}
          </div>
          <p role="status" className="sr-only">{looking ? t.looking : nothing ? t.nothing(typed) : typed && found ? t.count(found.groups.reduce((n, g) => n + g.n, 0)) : ""}</p>
        </div>
      </dialog>
    </>
  );
}
