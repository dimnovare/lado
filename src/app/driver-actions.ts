"use server";

import { and, count, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { cleanKg } from "@/core/clean";
import { readToken } from "@/core/driver";
import { PICTURES, sortOf } from "@/core/sniff";
import { db } from "@/db";
import { arrive, hasInvoice, loadOfLink } from "@/db/deals";
import { takeFile } from "@/db/door";
import { readWaiting } from "@/db/reading";
import { papers } from "@/db/schema";
import { secret } from "@/db/sign-in";
import { runRules, saveLoad } from "@/db/work";

// Everybody with the link can call these. So the link is checked every time, and it opens one load and nothing else.

const PAGES = 12, day = () => new Date().toISOString().slice(0, 10);
async function mine(token: string) {
  const at = typeof token === "string" ? readToken(secret(), token) : null, base = at && (await db()), load = base && (await loadOfLink(base, at));
  return load ? { base, load } : null;
}
/** A photo of the signed paper, or of the weight ticket while the truck is still being loaded. */
export async function driverPhoto(token: string, form: FormData): Promise<boolean> {
  const at = await mine(token), file = form.get("file");
  if (!at || !(file instanceof File) || !file.size) return false;
  const { base, load } = at, [{ n }] = await base.select({ n: count() }).from(papers).where(eq(papers.loadId, load.id));
  if (n >= PAGES) return false;
  const bytes = new Uint8Array(await file.arrayBuffer()), sort = sortOf("", bytes);
  // Nothing but a picture: a stranger with a link must not be able to bring in an invoice or a table.
  if (!Object.hasOwn(PICTURES, sort)) return false;
  const got = await takeFile(base, load.companyId, `${load.planned ? "weight" : "CMR"}-${load.id}-${n + 1}.${sort === "jpeg" ? "jpg" : sort}`, bytes, { loadId: load.id }), paper = got.find((g) => g.what === "paper");
  if (!paper || paper.what !== "paper") return false;
  await base.update(papers).set({ kind: load.planned ? "ticket" : "note" }).where(and(eq(papers.id, paper.id), eq(papers.companyId, load.companyId)));
  if (!load.planned && !load.arrived) await arrive(base, load.companyId, load.id, day());
  after(() => readWaiting(base, load.companyId));
  revalidatePath("/", "layout");
  return true;
}
/** The weight at loading for a planned load, otherwise what the receiver weighed. */
export async function driverWeight(token: string, typed: string): Promise<boolean> {
  const at = await mine(token), kg = cleanKg(typeof typed === "string" ? typed.slice(0, 20) : "");
  if (!at || kg === null || kg < 100 || kg > 60_000) return false;
  const { base, load } = at;
  if (load.planned) { if ((await saveLoad(base, load.companyId, load.id, { kg: String(kg), date: day() }, "driver"))?.length !== 0) return false; await runRules(base, load.companyId, [load.id]); }
  else if (await hasInvoice(base, load.companyId, load.id)) return false;
  else await arrive(base, load.companyId, load.id, load.arrived ?? day(), kg, "driver");
  revalidatePath("/", "layout");
  return true;
}
