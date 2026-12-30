// Allowed weight differences of one company, and the loads that are further apart than that.

import { and, asc, eq, isNotNull, or } from "drizzle-orm";
import { partyKey } from "@/core/cards";
import { offOf, showPct, type Off, type Slack, type Slacks } from "@/core/slack";
import type { Db } from "./open";
import { getPrefs, savePrefs, type Prefs } from "./papers";
import { changes, loads, moneyLog, parties } from "./schema";

type Card = Pick<typeof parties.$inferSelect, "key" | "slack" | "slackPct">;
/** One number of a company's own limit may be left out; then it is nothing, not the usual one. Both left out: no own limit. */
export const slacksFrom = (prefs: Pick<Prefs, "slack" | "slackPct">, cards: Card[]): Slacks => ({
  usual: { kg: prefs.slack, pct: prefs.slackPct },
  own: new Map(cards.flatMap((c): [string, Slack][] => (c.slack === null && c.slackPct === null ? [] : [[c.key, { kg: c.slack ?? 0, pct: c.slackPct ?? 0 }]]))),
});
const withOwn = (db: Db, companyId: number) => db.select().from(parties).where(and(eq(parties.companyId, companyId), or(isNotNull(parties.slack), isNotNull(parties.slackPct)))).orderBy(asc(parties.name));
export async function slacksOf(db: Db, companyId: number): Promise<Slacks> {
  const [prefs, cards] = await Promise.all([getPrefs(db, companyId), withOwn(db, companyId)]);
  return slacksFrom(prefs, cards);
}
export const listOwnSlacks = async (db: Db, companyId: number) => (await withOwn(db, companyId)).map((c) => ({ name: c.name, kg: c.slack ?? 0, pct: c.slackPct ?? 0 }));

/** name: one company, or null for everybody. to: null takes the own limit of a company away. What changes money is written down. */
export async function saveSlack(db: Db, companyId: number, name: string | null, to: Slack | null, who: string): Promise<void> {
  const key = name === null ? "" : partyKey(name);
  if (name === null ? !to : !key) return;
  if (name === null) await savePrefs(db, companyId, { slack: to!.kg, slackPct: to!.pct });
  else {
    const set = { slack: to?.kg ?? null, slackPct: to?.pct ?? null };
    if (to) await db.insert(parties).values({ companyId, key, name: name.trim(), ...set }).onConflictDoUpdate({ target: [parties.companyId, parties.key], set });
    else await db.update(parties).set(set).where(and(eq(parties.companyId, companyId), eq(parties.key, key)));
  }
  await db.insert(moneyLog).values({ companyId, who, what: "limit", about: [name, to && `${to.kg} kg, ${showPct(to.pct, "en")} %`].filter(Boolean).join(": ").slice(0, 500) });
}

type Weighed = Parameters<typeof offOf>[0];
/** The biggest difference first. */
export const offLoads = <L extends Weighed>(all: L[], slacks: Slacks): { load: L; off: Off }[] =>
  all.flatMap((load) => { const off = offOf(load, slacks); return off ? [{ load, off }] : []; }).sort((a, b) => Math.abs(b.off.differ) - Math.abs(a.off.differ));

/** "We know, leave it so." Holds for exactly this difference. */
export async function leaveOff(db: Db, companyId: number, id: number, who: string | null = null): Promise<void> {
  await db.transaction(async (tx) => {
    const at = and(eq(loads.id, id), eq(loads.companyId, companyId)), [l] = await tx.select({ kg: loads.kg, there: loads.there, offOk: loads.offOk }).from(loads).where(at).for("update");
    if (!l?.kg || !l.there || l.there - l.kg === l.offOk) return;
    await tx.update(loads).set({ offOk: l.there - l.kg }).where(at);
    await tx.insert(changes).values({ companyId, loadId: id, field: "there", before: String(l.there), after: "confirmed", who });
  });
}
