"use client";

import { bringBack, throwPaper } from "@/app/actions";
import type { Lang } from "@/text";
import { UndoRows } from "./trash";

/** The list of papers. A paper goes into the bin and the list stays where it is. */
export function PaperRows({ lang, papers, empty, all }: { lang: Lang; all?: string; papers: { id: number; name: string; bin: boolean; row: React.ReactNode }[]; empty: React.ReactNode }) {
  return <UndoRows lang={lang} says="papers" all={all} empty={empty} items={papers.map(({ bin, ...p }) => ({ ...p, ...(bin && { go: async () => { const r = await throwPaper(p.id); return r && (() => bringBack(r.bin)); } }) }))} />;
}
