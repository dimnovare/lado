import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { db } from "@/db";
import { getImport, getSource } from "@/db/work";
import { countryList } from "@/text";
import { Match } from "@/ui/match";
import { shownSame } from "@/ui/show";
import { session } from "@/app/session";
import { Trail } from "@/ui/trail";

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await session()).t.match.title });

export default async function Page({ params }: PageProps<"/give/[id]">) {
  const { t, lang, company, may } = await session(), base = await db();
  if (!may("loads")) redirect("/no-right");
  const id = Number((await params).id);
  const file = Number.isSafeInteger(id) ? await getImport(base, company.id, id) : null;
  if (!file) notFound();
  if (file.doneAt) redirect(file.what === "companies" ? "/settings/companies" : "/give");
  const way = file.sourceId ? await getSource(base, company.id, file.sourceId) : null;
  // Three values of a column are enough to recognise it.
  const samples = file.headers.map((_, i) => file.rows.map((r) => r[i]).filter((c) => c !== null && String(c).trim()).slice(0, 3).map(String));
  return (
    <div>
      <Trail lang={lang} path={[[t.menu.give, "/give"]]} here={t.match.title} />
      <h1>{t.match.title}</h1>
      <p className="lead break-words">{t.match.lead(file.rows.length, file.fileName)}</p>
      <Match id={id} lang={lang} what={file.what} rows={file.rows.length} headers={file.headers} samples={samples} matches={file.matches} same={shownSame(way?.same ?? {})} unit={way?.unit ?? "auto"} countries={countryList(lang)} />
    </div>
  );
}
