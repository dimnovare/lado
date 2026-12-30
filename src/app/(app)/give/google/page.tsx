import type { Metadata } from "next";
import Link from "next/link";
import { SheetForm } from "@/ui/give-forms";
import { session } from "@/app/session";

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await session()).t.give.sheetTitle });

export default async function Page() {
  const { t, lang } = await session();
  return (
    <div className="mx-auto max-w-[760px]">
      <Link href="/give" className="link link-tall">{t.back}</Link>
      <h1 className="mt-1.5">{t.give.sheetTitle}</h1>
      <p className="lead">{t.give.sheetLead}</p>
      <ol className="mt-6 grid list-decimal gap-1.5 pl-6 marker:font-semibold">{t.give.sheetSteps.map((s) => <li key={s} className="pl-1.5">{s}</li>)}</ol>
      <p className="soft mt-4">{t.give.sheetWarn}</p>
      <SheetForm lang={lang} />
    </div>
  );
}
