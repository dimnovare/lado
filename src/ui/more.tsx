"use client";

import Link from "next/link";
import { useId, useRef, useState, useTransition } from "react";
import { LANGS, type Lang } from "@/text";
import { Icon, type IconName } from "./icons";

/** One line of the menu. href opens something, go does something. sure asks once more before it does. */
export type MoreItem = { icon: IconName; text: string; note?: string; href?: string; go?: () => unknown; sure?: string; yes?: string };

/** What is needed now and then stands behind three dots, so the page shows only what is needed always. Something that cannot be taken back comes last and asks in the same place. With "button" the list stands behind a button with words. */
export function More({ items, lang, of, button }: { items: (MoreItem | false | null | undefined | "")[]; lang: Lang; of?: string; button?: { icon: IconName; text: string } }) {
  const t = LANGS[lang].rare, id = useId(), list = useRef<HTMLDivElement>(null), dots = useRef<HTMLButtonElement>(null), following = useRef<AbortController>(null);
  const [asks, setAsks] = useState<MoreItem | null>(null), [busy, start] = useTransition();
  const all = items.filter((i): i is MoreItem => !!i);
  if (!all.length) return null;

  const close = () => list.current?.hidePopover();
  /** Under the button, or above it where there is no room below, and always inside the window. */
  const place = () => {
    const el = list.current!, b = dots.current!.getBoundingClientRect(), up = b.bottom > innerHeight - Math.min(360, all.length * 56 + 40) && b.top > innerHeight - b.bottom;
    Object.assign(el.style, { top: up ? "auto" : `${b.bottom + 6}px`, bottom: up ? `${innerHeight - b.top + 6}px` : "auto", ...(b.right < 330 ? { left: `${Math.max(12, b.left)}px`, right: "auto" } : { right: `${Math.max(12, document.documentElement.clientWidth - b.right)}px`, left: "auto" }) });
  };
  /** The list belongs to its button: it goes with it, and leaves together with it. */
  const follow = (e: Event) => { const b = dots.current?.getBoundingClientRect(); if (!b || !list.current) following.current?.abort(); else if (e.type === "scroll" && (b.bottom < 0 || b.top > innerHeight)) close(); else place(); };
  const lines = () => [...(list.current?.querySelectorAll<HTMLElement>("[data-line]") ?? [])];
  const keys = (e: React.KeyboardEvent) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key], ls = lines();
    if (e.key === "Tab") close();
    if (!ls.length || (!step && e.key !== "Home" && e.key !== "End")) return;
    e.preventDefault();
    const at = ls.indexOf(document.activeElement as HTMLElement);
    ls[e.key === "Home" ? 0 : e.key === "End" ? ls.length - 1 : (at + step! + ls.length) % ls.length].focus();
  };
  const act = (i: MoreItem) => start(async () => { await i.go?.(); close(); });

  return (
    <>
      <button ref={dots} type="button" popoverTarget={id} aria-haspopup="menu" disabled={busy} className={button ? "btn btn-quiet" : "dots"} aria-label={button ? undefined : of ? `${t.more}: ${of}` : t.more}>
        <Icon name={button?.icon ?? "dots"} size={button ? 20 : 24} />{button?.text}{button && <Icon name="down" size={18} />}
      </button>
      <div ref={list} id={id} popover="auto" className="rare" role={asks ? "group" : "menu"} aria-label={asks?.text ?? t.more} onKeyDown={keys}
        onBeforeToggle={(e) => { if (e.newState === "open") place(); }}
        onToggle={(e) => {
          following.current?.abort();
          if (e.newState !== "open") return setAsks(null);
          lines()[0]?.focus({ preventScroll: true });
          following.current = new AbortController();
          for (const moves of ["scroll", "resize"]) window.addEventListener(moves, follow, { passive: true, signal: following.current.signal });
        }}>
        {asks ? (
          <div className="rare-asks">
            <p>{asks.sure}</p>
            <p><button type="button" autoFocus className="btn btn-small bg-bad-ink!" disabled={busy} onClick={() => act(asks)}>{asks.yes ?? asks.text}</button><button type="button" className="link link-tall" disabled={busy} onClick={close}>{t.no}</button></p>
          </div>
        ) : all.map((i) => {
          const inside = <><Icon name={i.icon} size={20} /><span>{i.text}{i.note && <small>{i.note}</small>}</span></>, same = { "data-line": true, role: "menuitem", tabIndex: -1, className: `rare-line ${i.sure ? "is-bad" : ""}` };
          if (!i.href) return <button key={i.text} type="button" {...same} disabled={busy} onClick={() => (i.sure ? setAsks(i) : act(i))}>{inside}</button>;
          return /^mailto:|\.\w{3,4}(\?|$)/.test(i.href) ? <a key={i.text} {...same} href={i.href} onClick={close}>{inside}</a> : <Link key={i.text} {...same} href={i.href} onClick={close}>{inside}</Link>;
        })}
      </div>
    </>
  );
}
