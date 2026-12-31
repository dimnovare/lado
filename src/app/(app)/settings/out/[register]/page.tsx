import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { isRegister } from "@/core/registers";
import { db } from "@/db";
import { listOutlets } from "@/db/work";
import { OutletForm } from "@/ui/outlet-form";
import { session } from "@/app/session";
import { Trail } from "@/ui/trail";

const read = async (params: Promise<{ register: string }>) => { const r = (await params).register.toUpperCase(); return isRegister(r) ? r : null; };
export const generateMetadata = async ({ params }: PageProps<"/settings/out/[register]">): Promise<Metadata> => ({ title: await read(params) });

export default async function Page({ params }: PageProps<"/settings/out/[register]">) {
  const { t, lang, company } = await session(), r = await read(params);
  if (!r) notFound();
  const now = (await listOutlets(await db(), company.id))[r];
  return (
    <div>
      <Trail lang={lang} path={[[t.menu.set, "/settings"], [t.set.tabs.flow, "/settings"]]} here={r} />
      <h1>{r}</h1>
      <p className="lead">{t.reg.lead[r]}</p>
      <OutletForm key={company.id} register={r} lang={lang} {...now} />
    </div>
  );
}
