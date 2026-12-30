import "server-only";
import { notFound } from "next/navigation";
import { crossesBorder, extraFor, sidesOf } from "@/core/forms";
import { db } from "@/db";
import { listCards } from "@/db/work";
import { companyLoads, session } from "@/app/session";

/** The load with everything its papers need. Only loads that cross a border have these papers. */
export async function paperData(id: string) {
  const [{ t, lang, company }, loads] = await Promise.all([session(), companyLoads()]), load = loads.find((l) => String(l.id) === id);
  if (!load || !crossesBorder(load)) notFound();
  const extra = extraFor(load, loads, company.name), sides = sidesOf(load, extra, await listCards(await db(), company.id));
  return { t, lang, load, extra, sides };
}
