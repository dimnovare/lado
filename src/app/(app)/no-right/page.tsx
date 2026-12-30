import type { Metadata } from "next";
import { session } from "@/app/session";
import { db } from "@/db";
import { listPeople } from "@/db/people";

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await session()).t.noRight.title });

export default async function Page() {
  const { t, company } = await session(), owners = (await listPeople(await db(), company.id)).in.filter((p) => p.role === "owner");
  return <section className="mx-auto max-w-[640px] py-6 md:py-14"><h1>{t.noRight.title}</h1><p className="mt-4 text-[20px]">{t.noRight.lead}</p><ul className="rows mt-5">{owners.map((p) => <li key={p.id} className="row"><b className="break-all">{p.email}</b></li>)}</ul></section>;
}
