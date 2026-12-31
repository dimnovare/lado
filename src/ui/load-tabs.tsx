"use client";

import { LANGS, type Lang } from "@/text";
import { SubNav } from "./chrome";
import { useAt } from "./moving";

/** The table, the trucks, the papers and what was thrown away are four looks at the same work. */
export function LoadTabs({ lang, trucks, papers, bin }: { lang: Lang; trucks: boolean; papers: boolean; bin: boolean }) {
  const at = useAt(), t = LANGS[lang];
  const items: [string, string][] = [["/loads", t.trucks.table], ...(trucks ? [["/trucks", t.trucks.title] as [string, string]] : []), ...(papers ? [["/papers", t.papers.link] as [string, string]] : []), ...(bin ? [["/bin", t.bin.title] as [string, string]] : [])];
  return items.length > 1 ? <SubNav label={t.menu.loads} on={items.find(([href]) => at.startsWith(href))?.[0] ?? "/loads"} items={items} /> : null;
}
