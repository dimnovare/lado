import "server-only";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { cache } from "react";
import type { May, Part } from "@/core/people";
import { db } from "@/db";
import { moneyBook } from "@/db/money";
import { session } from "./session";

// What every action and every page with a right asks first.

/** The company of this request, only for somebody who may do this there. */
export async function here(right: May = "loads") {
  const { company, user, may } = await session();
  if (!may(right)) redirect("/no-right");
  return { db: await db(), company: company.id, name: company.name, country: company.country, who: user.email };
}
export const number = (v: unknown) => { const n = Number(v); return Number.isSafeInteger(n) && n > 0 ? n : 0; };
export const done = () => revalidatePath("/", "layout");

/** A page of a part that is off, or for which the person has no right, does not open. */
export async function room(part: Part, right: May) {
  const s = await session();
  if (!s.may(right)) redirect("/no-right");
  if (!s.prefs.parts.includes(part)) redirect("/settings/parts");
  return s;
}
export const book = cache(async () => { const { company } = await session(); return moneyBook(await db(), company.id); });
