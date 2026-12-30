import "server-only";
import { session } from "@/app/session";
import { showDate } from "@/core/clean";
import { sayAmount } from "@/core/money";
import { db } from "@/db";
import { chartOf, type MoneyBook } from "@/db/money";
import type { Lang } from "@/text";

export const today = () => new Date().toISOString().slice(0, 10);
/** Loads for a list, the newest first. */
export const loadPicks = (b: MoneyBook, always: (number | null)[] = []) => {
  const name = (l: MoneyBook["loads"][number]) => [l.ref, l.date && showDate(l.date), l.sender ?? l.fromPlace, l.kg && `${sayAmount(l.kg, "ru")} t`, l.truck].filter(Boolean).join(", ");
  return b.loads.filter((l, i) => i < 400 || always.includes(l.id)).map((l) => ({ value: String(l.id), name: name(l) || `${l.id}` }));
};
export const accountPicks = async (lang: Lang) => { const { company, prefs } = await session(); return prefs.parts.includes("books") ? (await chartOf(await db(), company.id)).map((a) => ({ value: a.code, name: `${a.code} ${a[lang]}` })) : []; };
export const partyNames = (b: MoneyBook, way: "in" | "out") => [...new Set([...b.loads.flatMap((l) => (way === "in" ? [l.sender, l.carrier] : [l.receiver])), ...b.invoices.filter((i) => i.way === way).map((i) => i.party)].filter((x): x is string => !!x))].slice(0, 400);
