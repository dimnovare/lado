import type { Metadata } from "next";
import Link from "next/link";
import { PasteForm } from "@/ui/give-forms";
import { session } from "@/app/session";

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await session()).t.give.pasteTitle });

export default async function Page() {
  const { t, lang } = await session();
  return (
    <div className="mx-auto max-w-[900px]">
      <Link href="/give" className="link link-tall">{t.back}</Link>
      <h1 className="mt-1.5">{t.give.pasteTitle}</h1>
      <p className="lead">{t.give.pasteLead}</p>
      <PasteForm lang={lang} />
    </div>
  );
}
