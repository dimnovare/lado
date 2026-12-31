import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { db } from "@/db";
import { getPrefs } from "@/db/papers";
import { readerReady } from "@/db/reading";
import { PaperCheck } from "@/ui/paper-check";
import { companyLoads, openPapers, paperOf, session } from "@/app/session";

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await session()).t.papers.title });

export default async function Page({ params, searchParams }: PageProps<"/paper/[id]">) {
  const [{ lang, company, may }, loads, open, { id }, q] = await Promise.all([session(), companyLoads(), openPapers(), params, searchParams]), base = await db();
  const [paper, prefs] = await Promise.all([paperOf(id), getPrefs(base, company.id)]);
  if (!paper) notFound();
  const from = q.from === "check" ? "check" : "load";
  return <PaperCheck paper={paper} loads={loads} lang={lang} to={typeof q.load === "string" ? q.load : null} find={typeof q.find === "string" ? q.find.slice(0, 100) : ""} reads={prefs.reader && readerReady() ? "on" : "off"} self={q.do === "self"} owner={may("company")} others={open.filter((p) => p.id !== paper.id).length} next={from} skip={from === "check" ? "/check?n=1" : undefined} />;
}
