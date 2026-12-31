import "server-only";
// Faults of LADO itself. Each kind is counted once a day, and only the first one of the day sends a letter,
// so that one fault that comes back a thousand times is one row and one letter.

import { count, eq, sql } from "drizzle-orm";
import { plainFault } from "@/core/fault";
import { db } from "./index";
import { sendLetter } from "./letters";
import { faults } from "./schema";

/** So many kinds a day are told by letter. The rest is only counted. */
const LETTERS = 5;
const kept = globalThis as unknown as { ladoTold?: number };

export async function noteFault(err: unknown, place: string): Promise<void> {
  const what = plainFault(err), to = process.env.LADO_ALARM_TO;
  console.error(JSON.stringify({ fault: what, place }));
  let tell = false;
  try {
    const base = await db(), day = new Date().toISOString().slice(0, 10);
    const [row] = await base.insert(faults).values({ day, place, what }).onConflictDoUpdate({ target: [faults.day, faults.place, faults.what], set: { n: sql`${faults.n} + 1`, last: sql`now()` } }).returning({ n: faults.n });
    tell = row.n === 1 && (await base.select({ n: count() }).from(faults).where(eq(faults.day, day)))[0].n <= LETTERS;
  } catch { // the database itself is the fault: one letter an hour
    if (Date.now() - (kept.ladoTold ?? 0) > 3_600_000) { kept.ladoTold = Date.now(); tell = true; }
  }
  if (tell && to) await sendLetter({ to, subject: `LADO: ${what}`.slice(0, 120), lang: "en", short: place, title: "Something went wrong in LADO", lines: [what, place], foot: [`The same fault is told once a day. The table "faults" counts how often it came.`] }).catch(() => false);
}
