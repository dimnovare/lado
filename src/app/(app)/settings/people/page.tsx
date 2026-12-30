import type { Metadata } from "next";
import { ownDomain } from "@/core/people";
import { db } from "@/db";
import { listPeople } from "@/db/people";
import { address } from "@/db/sign-in";
import { session } from "@/app/session";
import { Tabs } from "@/ui/chrome";
import { PeoplePanel } from "@/ui/people-panel";

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await session()).t.people.title });

export default async function Page() {
  const { t, lang, company, user, may } = await session(), people = await listPeople(await db(), company.id);
  return (
    <>
      <Tabs lang={lang} />
      <div className="max-w-[900px]"><h1>{t.people.title}</h1><p className="lead">{t.people.lead}</p>
        <PeoplePanel key={company.id} lang={lang} people={people} me={user.id} mine={ownDomain(user.email)} can={may("company")} address={address()} /></div>
    </>
  );
}
