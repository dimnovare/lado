import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { and, count, eq, inArray } from "drizzle-orm";
import { loadOfLink } from "@/db/deals";
import { showDate, showKg } from "@/core/clean";
import { readToken } from "@/core/driver";
import { db } from "@/db";
import { papers } from "@/db/schema";
import { secret } from "@/db/sign-in";
import { DRIVER, DRIVER_LANGS, driverLang, isDriverLang } from "@/text/driver";
import { DriverPanel } from "@/ui/driver-panel";
import { Mark } from "@/ui/icons";

export const metadata: Metadata = { title: "LADO", robots: { index: false, follow: false }, referrer: "no-referrer" };

/** One load for the person who drives it. No prices, no other loads, no account. */
export default async function Page({ params, searchParams }: PageProps<"/d/[token]">) {
  const [{ token }, q, h] = await Promise.all([params, searchParams, headers()]), lang = isDriverLang(q.l) ? q.l : driverLang(h.get("accept-language")), t = DRIVER[lang], at = readToken(secret(), decodeURIComponent(token));
  const base = at && (await db()), load = base && (await loadOfLink(base, at));
  const [{ n }] = base && load ? await base.select({ n: count() }).from(papers).where(and(eq(papers.loadId, load.id), inArray(papers.kind, load.planned ? ["ticket"] : ["note", "annex"]))) : [{ n: 0 }];
  return (
    <main lang={lang} className="mx-auto max-w-[520px] px-5 pt-5 pb-16">
      <div className="mb-7 flex items-center gap-2 text-[26px] font-bold"><Mark />LADO</div>
      {load ? <>
        <h1 className="text-[30px]!">{load.fromPlace ?? "?"} – {load.toPlace ?? "?"}</h1>
        <p className="mt-2 text-[20px]">{[load.date && showDate(load.date), load.material, load.truck, load.ref].filter(Boolean).join(", ")}</p>
        <div className="mt-7"><DriverPanel key={`${load.planned}`} token={token} lang={lang} planned={load.planned} photos={n} weight={load.there ? showKg(load.there) : ""} /></div>
        <p className="soft mt-10">{t.foot}</p>
      </> : <><h1 className="text-[30px]!">{t.gone}</h1><p className="mt-3 text-[20px]">{t.goneText}</p></>}
      <nav aria-label="Language" className="mt-6 flex flex-wrap gap-2">{DRIVER_LANGS.map(([v, name]) => <Link key={v} href={`/d/${token}?l=${v}`} replace scroll={false} lang={v} aria-current={v === lang ? "true" : undefined} className="pill">{name}</Link>)}</nav>
    </main>
  );
}
