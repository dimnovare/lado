"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";
import { around, type Leaf, leafOf, stepsBack } from "@/core/way";
import { LANGS, type Lang } from "@/text";
import { Icon } from "./icons";

const KEY = (leaf: Leaf) => `lado-list:${leaf}`;
/** Remembers the list a page is opened from, so that one can go on to the next without coming back. A list that is longer than the page says itself what it holds. */
export function keepList(a: HTMLAnchorElement) {
  const leaf = leafOf(a.pathname);
  if (!leaf || a.closest(".trail")) return;
  const box = a.closest<HTMLElement>("[data-list]") ?? a.closest("ul, tbody"), all = box instanceof HTMLElement && box.dataset.list ? box.dataset.list.split(",") : [...(box?.querySelectorAll("a") ?? [])].flatMap((x) => { const l = leafOf(x.pathname); return l?.[0] === leaf[0] ? [l[1]] : []; });
  try { sessionStorage.setItem(KEY(leaf[0]), [...new Set(all)].join(",")); } catch { /* without a memory there is simply no next one */ }
}
const kept = (leaf: Leaf) => { try { return sessionStorage.getItem(KEY(leaf)); } catch { return null; } };
const still = () => () => {};

/** Where somebody really was. A browser that does not tell leads one step up instead. */
function cameFrom() {
  const n = (window as { navigation?: { entries(): { url: string | null }[]; currentEntry: { index: number } | null } }).navigation, at = n?.currentEntry?.index;
  if (!n || at === undefined) return 0;
  return stepsBack(n.entries().slice(0, at).map((e) => (e.url ? new URL(e.url).pathname : "")), location.pathname);
}

/** The path to a page that stands inside another one: back, where it is, and on to the next. up: where "back" leads when nobody came from anywhere. */
export function Trail({ lang, path, here, up = path[path.length - 1][1] }: { lang: Lang; path: [name: string, href: string][]; here: string; up?: string }) {
  const t = LANGS[lang], leaf = leafOf(usePathname()), list = useSyncExternalStore(still, () => (leaf ? kept(leaf[0]) : null), () => null), by = leaf && around(list, leaf[1]);
  const hop = (id: string | null, way: "before" | "after") => {
    const says = t.trail[way][leaf![0]], in_ = way === "before" ? <><Icon name="down" size={18} className="rotate-90" /><b>{says}</b></> : <><b>{says}</b><Icon name="down" size={18} className="-rotate-90" /></>;
    return id ? <Link href={`/${leaf![0]}/${id}`} replace aria-label={says}>{in_}</Link> : <i aria-hidden="true">{in_}</i>;
  };
  return (
    <nav aria-label={t.trail.name} className="trail no-print">
      <Link href={up} className="trail-back" aria-label={t.back} title={t.back} onClick={(e) => {
        const n = e.metaKey || e.ctrlKey || e.shiftKey ? 0 : cameFrom();
        if (n) { e.preventDefault(); e.stopPropagation(); history.go(-n); }
      }}><Icon name="down" size={20} className="rotate-90" /></Link>
      <ol>{path.map(([name, href], i) => <li key={name} className={i === path.length - 1 ? "is-up" : ""}><Link href={href}>{name}</Link><Icon name="down" size={18} className="-rotate-90" /></li>)}<li aria-current="page"><span>{here}</span></li></ol>
      {by && <div className="hops">{hop(by.before, "before")}<span>{t.trail.of(by.n, by.of)}</span>{hop(by.after, "after")}</div>}
    </nav>
  );
}
