import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { OPEN_FOR_REAL } from "@/core/plans";
import { language, visitor } from "@/app/session";
import { hasGoogle, hasLetters, isLocal } from "@/db/sign-in";
import { SignIn } from "@/ui/sign-in";

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await language()).t.door.title });

export default async function Page({ searchParams }: PageProps<"/sign-in">) {
  const [{ t, lang }, who, q] = await Promise.all([language(), visitor(), searchParams]);
  if (who) redirect("/today");
  return (
    <div className="wrap">
      <section className="mx-auto max-w-[520px] py-4 md:py-10">
        <SignIn lang={lang} google={hasGoogle()} letters={hasLetters()} failed={typeof q.error === "string"} />
        {!isLocal() && !OPEN_FOR_REAL && <p className="again mt-6 mb-0!">{t.account.trial}</p>}
        <p className="soft mt-8 border-t border-line pt-5">{t.door.fresh}</p>
      </section>
    </div>
  );
}
