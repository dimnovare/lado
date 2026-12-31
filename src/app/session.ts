import "server-only";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { can, type May } from "@/core/people";
import { db } from "@/db";
import { getPaper, getPrefs, listPapers, papersOf, papersToSettle } from "@/db/papers";
import { adopt, companiesOf, letIn } from "@/db/people";
import { auth, hasPeople, isLocal } from "@/db/sign-in";
import { listLoads } from "@/db/work";
import { isLang, LANGS, type Lang } from "@/text";

/** The language chosen before; otherwise the one the browser asks for. */
export const language = cache(async (): Promise<{ lang: Lang; t: (typeof LANGS)[Lang] }> => {
  const said = (await cookies()).get("lang")?.value;
  if (isLang(said)) return { lang: said, t: LANGS[said] };
  const asks = (await headers()).get("accept-language") ?? "", lang: Lang = /^\s*et\b/i.test(asks) ? "et" : /^\s*(ru|be|kk)\b/i.test(asks) ? "ru" : "en";
  return { lang, t: LANGS[lang] };
});

/** Who is signed in, or null. Before a database is connected nobody can be, and the front page is still shown. */
export const visitor = cache(async () => !hasPeople() ? null : (await (await auth()).api.getSession({ headers: await headers() }))?.user ?? null);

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

// First who is asking, then the database: a stranger is sent to the door even while the database is away.
export const companyLoads = cache(async () => { const { company } = await session(); return listLoads(await db(), company.id); });
/** Papers, only through these four. Any paper may show a price, and neither its name nor its words can promise that it does not. So they open only for people who also say yes to invoices, never by what is on them. */
const eyes = async () => { const { company, may } = await session(); return may("approve") ? { base: await db(), company: company.id } : null; };
/** Papers that wait for an answer: which load, or which value is right. */
export const openPapers = cache(async () => { const e = await eyes(); return e ? papersToSettle(e.base, e.company) : []; });
export const allPapers = cache(async () => { const e = await eyes(); return e ? listPapers(e.base, e.company) : []; });
export const loadPapers = cache(async (loadId: number) => { const e = await eyes(); return e ? papersOf(e.base, e.company, loadId) : []; });
export const paperOf = cache(async (id: unknown) => { const n = Number(id), e = await eyes(); return e && Number.isSafeInteger(n) ? getPaper(e.base, e.company, n) : null; });
