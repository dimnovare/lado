import type { Metadata } from "next";
import Link from "next/link";
import { PasteForm } from "@/ui/give-forms";
import { session } from "@/app/session";
import { Trail } from "@/ui/trail";

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await session()).t.give.pasteTitle });

export default async function Page() {
  const { t, lang } = await session();
  return (
    <div>
      <Trail lang={lang} path={[[t.menu.give, "/give"]]} here={t.give.pasteTitle} />
      <h1>{t.give.pasteTitle}</h1>
      <p className="lead">{t.give.pasteLead}</p>
      <PasteForm lang={lang} />
    </div>
  );
}
