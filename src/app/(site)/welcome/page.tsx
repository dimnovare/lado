import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { language, me } from "@/app/session";
import { countryList } from "@/text";
import { Welcome } from "@/ui/welcome";

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await language()).t.welcome.title });

/** Signed in, but no company has let this person in yet; or somebody who works for several wants one more. */
export default async function Page({ searchParams }: PageProps<"/welcome">) {
  const [{ t, lang }, { user, companies }, q] = await Promise.all([language(), me(), searchParams]);
  if (companies.length && !q.more) redirect("/today");
  return (
    <div className="wrap">
      <h1>{companies.length ? t.welcome.more : t.welcome.title}</h1>
      <p className="lead">{t.welcome.lead(user.email)}</p>
      <Welcome lang={lang} countries={countryList(lang)} />
    </div>
  );
}
