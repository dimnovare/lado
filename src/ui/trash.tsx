"use client";

import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { type Kept, withThrown } from "@/core/thrown";
import { LANGS, type Lang } from "@/text";
import { Icon } from "./icons";

// Throwing away looks the same everywhere: one bin sign. What can come back goes at once and can be undone:
// in a list the row stays crossed out with Undo in the place of the bin, from its own page a bar says it.
// What cannot come back asks first, in the same place and by its name.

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

/** go: throws the row away and gives back what undoes it, or null when it did not go. Without it the row has no bin. */
export type UndoRow = { id: string | number; name: string; /** what the sign does, when it is not "Throw away" */ does?: string; row: React.ReactNode; go?: () => Promise<(() => Promise<unknown>) | null> };
type Thrown = Kept<UndoRow> & { undo: Promise<(() => Promise<unknown>) | null>; coming?: boolean; high: number };
const PAUSE = 500;

/** A list with bins. What is thrown away stays in its place, crossed out, until somebody leaves the page; how many there are stands above the list. */
export function UndoRows({ lang, items, says = "gone", empty, all, className = "" }: { lang: Lang; items: UndoRow[]; says?: "papers" | "gone"; empty?: React.ReactNode; all?: string; className?: string }) {
  const t = LANGS[lang], [thrown, setThrown] = useState<Thrown[]>([]), [, start] = useTransition(), box = useRef<HTMLDivElement>(null), pressed = useRef(0), held = useRef<{ id: string | number; top: number | null } | null>(null);
  const rows = withThrown(items, thrown), of = (id: string | number) => thrown.find((x) => x.item.id === id), away = thrown.filter((x) => !x.coming);
  const line = (id: string | number) => [...(box.current?.querySelectorAll<HTMLElement>("[data-row]") ?? [])].find((e) => e.dataset.row === String(id));
  // A second press right after the first one was meant for the first one.
  const again = () => { const now = Date.now(), soon = now - pressed.current < PAUSE; if (!soon) pressed.current = now; return soon; };
  const hold = (id: string | number, still = true) => { held.current = { id, top: still ? (line(id)?.getBoundingClientRect().top ?? null) : null }; };
  const settle = (ids: (string | number)[]) => setThrown((l) => l.map((x) => (ids.includes(x.item.id) ? { ...x, coming: true, back: true } : x)));

  const toss = (item: UndoRow) => {
    if (again()) return;
    let undo: Thrown["undo"] = Promise.resolve(null);
    start(async () => { undo = item.go!(); if (!(await undo)) start(() => settle([item.id])); });
    hold(item.id);
    const high = Math.ceil(line(item.id)?.querySelector(".row > .min-w-0")?.getBoundingClientRect().height ?? 0);
    setThrown((l) => [...l.filter((x) => x.item.id !== item.id), { item, before: rows.slice(0, rows.findIndex((r) => r.id === item.id)).map((r) => r.id), undo, high }]);
  };
  const back = (some: Thrown[], still = true) => {
    if (again()) return;
    const ids = some.map((x) => x.item.id);
    hold(ids[0], still);
    setThrown((l) => l.map((x) => (ids.includes(x.item.id) ? { ...x, coming: true } : x)));
    start(async () => { for (const x of some) await (await x.undo)?.(); start(() => settle(ids)); });
  };
  // The count above the list comes and goes. The row that was pressed stays under the finger all the same, and what was pressed keeps the keyboard.
  useLayoutEffect(() => {
    const h = held.current, el = h && line(h.id), room = box.current;
    held.current = null;
    if (!h || !el || !room) return;
    const off = () => Math.round(el.getBoundingClientRect().top - h.top!), by = (n: number) => window.scrollBy({ top: n, behavior: "instant" });
    if (h.top !== null && off()) {
      by(off());
      const lacks = off(), page = document.documentElement;
      // A short page cannot move that far: it gets as much room below the list as it needs, and no more.
      if (lacks > 0) { const much = lacks + page.clientHeight; room.style.paddingBottom = `${much}px`; room.style.paddingBottom = `${Math.max(0, much - (page.scrollHeight - page.clientHeight - window.scrollY - lacks))}px`; by(lacks); }
    }
    if (!away.length) room.style.paddingBottom = "";
    el.querySelector<HTMLElement>("[data-does]")?.focus({ preventScroll: true });
  });
  return (
    <div ref={box} className={className}>
      <div role="status">{away.length > 0 && <div className="thrown no-print"><b>{t.trash[says](away.length)}</b><button type="button" className="link link-tall" onClick={() => back(away, false)}>{t.trash.undoAll}</button></div>}</div>
      {!rows.length ? empty : (
        <ul data-list={all} className="rows">
          {rows.map((r) => {
            const x = of(r.id), is = !!x && !x.coming;
            return (
              <li key={r.id} data-row={r.id} className={`row-act ${is ? "is-away" : ""}`}>
                <div className="row-of" inert={is} style={is && x.high ? ({ "--high": `${x.high}px` } as React.CSSProperties) : undefined}>{r.row}</div>
                {is ? <button type="button" data-does className="btn btn-quiet btn-small" aria-label={`${t.load.undo}: ${r.name}`} onClick={() => back([x])}>{t.load.undo}</button>
                  : r.go && <button type="button" data-does className="dots trash" aria-label={`${r.does ?? t.trash.throw}: ${r.name}`} data-hint={r.does ?? t.trash.throw} onClick={() => (!x || x.back) && toss(r)}><Icon name="bin" size={22} /></button>}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
