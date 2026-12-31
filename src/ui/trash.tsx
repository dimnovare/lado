"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore, useTransition } from "react";
import { LANGS, type Lang } from "@/text";
import { Icon } from "./icons";

// Throwing away looks the same everywhere: one bin sign. What can come back goes at once and can be undone;
// what cannot come back asks first, in the same place and by its name.

type Gone = { key: number; says: string; undo?: () => Promise<unknown> };
let last: Gone | null = null, count = 0;
const ears = new Set<() => void>(), listen = (f: () => void) => { ears.add(f); return () => { ears.delete(f); }; };
const put = (g: Gone | null) => { last = g; ears.forEach((f) => f()); };
export const gone = (says: string, undo?: Gone["undo"]) => put({ key: ++count, says, undo });

/** Says what has just gone and brings it back. It stands in the frame of the app, so it stays when the page under it changes. */
export function GoneBar({ lang }: { lang: Lang }) {
  const g = useSyncExternalStore(listen, () => last, () => null), t = LANGS[lang], [near, setNear] = useState(false), [busy, start] = useTransition(), [back, setBack] = useState(0);
  useEffect(() => { if (!g || near || busy) return; const end = setTimeout(() => put(null), back === g.key ? 2500 : 10_000); return () => clearTimeout(end); }, [g, near, busy, back]);
  return (
    <div role="status">
      {g && (
        <div key={g.key} className="just gone no-print" onPointerEnter={() => setNear(true)} onPointerLeave={() => setNear(false)} onFocus={() => setNear(true)} onBlur={() => setNear(false)}>
          <Icon name={back === g.key ? "tick" : "bin"} size={22} className={back === g.key ? "text-ok-ink" : "text-act"} /><span className="min-w-0 flex-1 basis-[180px] break-words">{back === g.key ? t.trash.back : g.says}</span>
          {g.undo && back !== g.key && <button type="button" className="btn btn-quiet btn-small" disabled={busy} onClick={() => start(async () => { await g.undo!(); setBack(g.key); })}>{t.load.undo}</button>}
          <button type="button" className="finder-x" aria-label={t.find.close} onClick={() => put(null)}><Icon name="close" size={18} /></button>
        </div>
      )}
    </div>
  );
}

type Props = { lang: Lang; name: string; /** what the sign does, when it is not "Throw away" */ label?: string; /** the question, only for what cannot come back */ sure?: string; yes?: string; className?: string; words?: boolean; go: () => Promise<unknown> };
export function Trash({ lang, name, label, sure, yes, className = "", words, go }: Props) {
  const t = LANGS[lang].trash, [asks, setAsks] = useState(false), [busy, start] = useTransition(), does = label ?? t.throw;
  const act = () => start(async () => { await go(); setAsks(false); });
  if (asks) return (
    <div role="group" aria-label={`${does}: ${name}`} className="says says-bad trash-asks" onKeyDown={(e) => e.key === "Escape" && setAsks(false)}>
      <span className="min-w-0 flex-1 basis-[240px] break-words">{sure}</span>
      <button type="button" autoFocus className="btn btn-small bg-bad-ink!" disabled={busy} data-busy={busy || undefined} onClick={act}>{yes ?? does}</button>
      <button type="button" className="link link-tall text-bad-ink!" disabled={busy} onClick={() => setAsks(false)}>{LANGS[lang].rare.no}</button>
    </div>
  );
  return <button type="button" className={`${words ? "link link-tall gap-2" : "dots trash"} ${className}`} disabled={busy} aria-label={`${does}: ${name}`} data-hint={words ? undefined : does} onClick={() => (sure ? setAsks(true) : act())}><Icon name="bin" size={words ? 20 : 22} />{words && does}</button>;
}

/** A paper or an invoice: into the bin, and from the page about it back to its list. */
export function ToBin({ lang, name, go, back, words }: { lang: Lang; name: string; words?: boolean; go: () => Promise<{ bin: number; to?: string } | null>; back: (bin: number) => Promise<string | null> }) {
  const router = useRouter(), t = LANGS[lang].trash;
  return <Trash lang={lang} name={name} words={words} go={async () => { const r = await go(); if (!r) return; gone(t.inBin(name), async () => { const at = await back(r.bin); if (r.to && at?.startsWith("/")) router.push(at); }); if (r.to) router.push(r.to); }} />;
}
