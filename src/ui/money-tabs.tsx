"use client";

import { LANGS, type Lang } from "@/text";
import { SubNav } from "./chrome";
import { useAt } from "./moving";
import { usePathname } from "next/navigation";
import { isInner } from "@/core/way";

export function MoneyTabs({ lang, all, books }: { lang: Lang; all: boolean; books: boolean }) {
  const at = useAt(), here = usePathname(), t = LANGS[lang].money.tabs;
  if (!all || isInner(here)) return null;
  const items: [string, string][] = [["/money", t.in], ["/money/out", t.out], ["/money/bank", t.bank], ...(books ? ([["/money/books", t.books]] as [string, string][]) : []), ["/money/own", t.own]];
  return <SubNav label={LANGS[lang].money.title} items={items} on={items.slice(1).find(([href]) => at.startsWith(href))?.[0] ?? "/money"} />;
}
