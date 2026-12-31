// Who may come in. A person signs in with an address; what they see depends on the companies that let this address in.

import { and, asc, count, eq, isNull, notExists, sql } from "drizzle-orm";
import { cleanEmail, ownDomain, type Role } from "@/core/people";
import type { Db } from "./open";
import { companies, invites, members, outs, rateLimit, user } from "./schema";

export type Who = { id: string; email: string; emailVerified: boolean };
export type MyCompany = { id: number; name: string; country: string; readsADay: number; role: Role };

export const companiesOf = (db: Db, userId: string): Promise<MyCompany[]> =>
  db.select({ id: companies.id, name: companies.name, country: companies.country, readsADay: companies.readsADay, role: members.role }).from(members).innerJoin(companies, eq(companies.id, members.companyId)).where(eq(members.userId, userId)).orderBy(asc(companies.id));

/** Counts one try and says whether it is still within the limit. A new count starts when the time is over. */
export async function within(db: Db, key: string, most: number, ms: number, now = Date.now()): Promise<boolean> {
  const fresh = sql`${rateLimit.lastRequest} < ${now - ms}`;
  const [{ count }] = await db.insert(rateLimit).values({ id: key, key, count: 1, lastRequest: now })
    .onConflictDoUpdate({ target: rateLimit.key, set: { count: sql`case when ${fresh} then 1 else ${rateLimit.count} + 1 end`, lastRequest: sql`case when ${fresh} then ${now} else ${rateLimit.lastRequest} end` } }).returning({ count: rateLimit.count });
  return count <= most;
}
/** Lets a person into every company that waits for this address. Only an address that was proved counts. Returns how many companies opened. */
export async function letIn(db: Db, who: Who): Promise<number> {
  const email = cleanEmail(who.email);
  if (!email || !who.emailVerified) return 0;
  const domain = ownDomain(email);
  const [asked, byDomain] = await Promise.all([
    db.select().from(invites).where(eq(invites.email, email)),
    domain ? db.select({ companyId: companies.id, role: companies.domainRole }).from(companies).where(and(eq(companies.domain, domain), notExists(db.select().from(outs).where(and(eq(outs.companyId, companies.id), eq(outs.email, email)))))) : [],
  ]);
  const rows = [...asked, ...byDomain].flatMap((x) => (x.role ? [{ companyId: x.companyId, userId: who.id, role: x.role }] : []));
  // The invitation comes first, so it wins over the domain; somebody who is in already keeps the role they have.
  const first = rows.filter((r, i) => rows.findIndex((x) => x.companyId === r.companyId) === i);
  return db.transaction(async (tx) => {
    const put = first.length ? await tx.insert(members).values(first).onConflictDoNothing().returning() : [];
    if (asked.length) await tx.delete(invites).where(eq(invites.email, email));
    return put.length;
  });
}

/** On this computer only: companies made before there was a sign-in go to the first person who signs in. */
export async function adopt(db: Db, userId: string) {
  const alone = await db.select({ id: companies.id }).from(companies).leftJoin(members, eq(members.companyId, companies.id)).where(isNull(members.userId));
  const [{ n }] = await db.select({ n: count() }).from(members);
  if (!n && alone.length) await db.insert(members).values(alone.map((c) => ({ companyId: c.id, userId, role: "owner" as const }))).onConflictDoNothing();
}

/** A new company with its own empty table. Who makes it, runs it. */
export const foundCompany = (db: Db, userId: string, name: string, country: string): Promise<number> => db.transaction(async (tx) => {
  const [{ id }] = await tx.insert(companies).values({ name, country }).returning({ id: companies.id });
  await tx.insert(members).values({ companyId: id, userId, role: "owner" });
  return id;
});

export type People = { in: { id: string; name: string; email: string; role: Role }[]; asked: { email: string; role: Role }[]; domain: string | null; domainRole: Role | null };
export async function listPeople(db: Db, companyId: number): Promise<People> {
  const [there, asked, [c]] = await Promise.all([
    db.select({ id: user.id, name: user.name, email: user.email, role: members.role }).from(members).innerJoin(user, eq(user.id, members.userId)).where(eq(members.companyId, companyId)).orderBy(asc(members.createdAt)),
    db.select({ email: invites.email, role: invites.role }).from(invites).where(eq(invites.companyId, companyId)).orderBy(asc(invites.createdAt)),
    db.select().from(companies).where(eq(companies.id, companyId)),
  ]);
  return { in: there, asked, domain: c?.domain ?? null, domainRole: c?.domainRole ?? null };
}

/** Somebody who has signed in before is in at once; everybody else as soon as they sign in. */
export async function invite(db: Db, companyId: number, typed: string, role: Role): Promise<"bad" | "there" | "in" | "waits"> {
  const email = cleanEmail(typed);
  if (!email) return "bad";
  await db.delete(outs).where(and(eq(outs.companyId, companyId), eq(outs.email, email)));
  const [known] = await db.select().from(user).where(eq(user.email, email));
  if (known?.emailVerified) {
    const put = await db.insert(members).values({ companyId, userId: known.id, role }).onConflictDoNothing().returning();
    return put.length ? "in" : "there";
  }
  await db.insert(invites).values({ companyId, email, role }).onConflictDoUpdate({ target: [invites.companyId, invites.email], set: { role } });
  return "waits";
}
export const uninvite = (db: Db, companyId: number, email: string) => db.delete(invites).where(and(eq(invites.companyId, companyId), eq(invites.email, email)));

/** Somebody has to be able to let people in, so the last one who runs the company cannot be changed or removed. */
export const setRole = (db: Db, companyId: number, userId: string, role: Role | null): Promise<boolean> => db.transaction(async (tx) => {
  const owners = await tx.select({ id: members.userId }).from(members).where(and(eq(members.companyId, companyId), eq(members.role, "owner"))).for("update");
  if (role !== "owner" && owners.length === 1 && owners[0].id === userId) return false;
  const at = and(eq(members.companyId, companyId), eq(members.userId, userId));
  const got = role ? await tx.update(members).set({ role }).where(at).returning() : await tx.delete(members).where(at).returning();
  if (!role && got.length) await tx.insert(outs).select(tx.select({ companyId: companies.id, email: sql<string>`lower(${user.email})`.as("email") }).from(companies).innerJoin(user, eq(user.id, userId)).where(eq(companies.id, companyId))).onConflictDoNothing();
  return got.length > 0;
});

/** Only the domain of the person who switches it on, and never one of a mail service for everybody. */
export async function setDomain(db: Db, companyId: number, who: Who, role: Role | null): Promise<boolean> {
  const domain = who.emailVerified ? ownDomain(who.email) : null;
  if (role === "owner" || (role && !domain)) return false;
  await db.update(companies).set({ domain: role ? domain : null, domainRole: role }).where(eq(companies.id, companyId));
  return true;
}
