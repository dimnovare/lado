import "server-only";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { can, type May } from "@/core/people";
import { db } from "@/db";
import { getPrefs, papersToSettle } from "@/db/papers";
import { adopt, companiesOf, letIn } from "@/db/people";
import { auth, isLocal } from "@/db/sign-in";
import { listLoads } from "@/db/work";
import { isLang, LANGS, type Lang } from "@/text";

/** The language chosen before; otherwise the one the browser asks for. */
export const language = cache(async (): Promise<{ lang: Lang; t: (typeof LANGS)[Lang] }> => {
  const said = (await cookies()).get("lang")?.value;
  const lang: Lang = isLang(said) ? said : /^\s*(ru|be|kk)\b/i.test((await headers()).get("accept-language") ?? "") ? "ru" : "en";
  return { lang, t: LANGS[lang] };
});

/** Who is signed in, or null. */
export const visitor = cache(async () => (await (await auth()).api.getSession({ headers: await headers() }))?.user ?? null);

/** Who is signed in and which companies let this person in. */
export const me = cache(async () => {
  const user = await visitor();
  if (!user) redirect("/sign-in");
  const base = await db();
  let companies = await companiesOf(base, user.id);
  if (!companies.length) {
    await letIn(base, user);
    if (isLocal()) await adopt(base, user.id);
    companies = await companiesOf(base, user.id);
  }
  return { user, companies };
});

/** Language, person and company of this request. Only companies the person belongs to can be chosen; the cookie only remembers which. */
export const session = cache(async () => {
  const [{ lang, t }, { user, companies }, jar] = await Promise.all([language(), me(), cookies()]);
  if (!companies.length) redirect("/welcome");
  const company = companies.find((c) => String(c.id) === jar.get("company")?.value) ?? companies[0];
  const prefs = await getPrefs(await db(), company.id);
  return { lang, t, user, companies, company, prefs, may: (m: May) => can(company.role, m) };
});

export const companyLoads = cache(async () => listLoads(await db(), (await session()).company.id));
/** Papers that wait for an answer: which load, or which value is right. */
export const openPapers = cache(async () => papersToSettle(await db(), (await session()).company.id));
