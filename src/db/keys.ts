// Keys for programs. LADO keeps only a fingerprint of a key, so nobody can read a key out of the database.

import { createHash, randomBytes } from "node:crypto";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import type { Db } from "./open";
import { keys, sources } from "./schema";

/** look and help are for assistant programs: look only reads, help may also fill in what is empty. */
export type May = "give" | "take" | "table" | "look" | "help";
export const MAYS: May[] = ["table", "give", "take", "look", "help"];
export type Key = Pick<typeof keys.$inferSelect, "id" | "name" | "may" | "createdAt" | "usedAt">;

const fingerprint = (secret: string) => createHash("sha256").update(secret).digest("hex");

export const listKeys = (db: Db, companyId: number): Promise<Key[]> =>
  db.select({ id: keys.id, name: keys.name, may: keys.may, createdAt: keys.createdAt, usedAt: keys.usedAt }).from(keys).where(eq(keys.companyId, companyId)).orderBy(desc(keys.id));

/** The secret is given back once and never again. */
export async function makeKey(db: Db, companyId: number, name: string, may: May): Promise<string> {
  const secret = `lado_${randomBytes(24).toString("base64url")}`;
  await db.transaction(async (tx) => {
    // A program that gives loads is a way in like any other, so it stands among them.
    const [way] = may === "give" ? await tx.insert(sources).values({ companyId, kind: "program", name }).returning({ id: sources.id }) : [];
    await tx.insert(keys).values({ companyId, name, may, hash: fingerprint(secret), sourceId: way?.id ?? null });
  });
  return secret;
}

/** Takes effect at once. */
export const removeKey = (db: Db, companyId: number, id: number) => db.delete(keys).where(and(eq(keys.id, id), eq(keys.companyId, companyId)));

export async function useKey(db: Db, secret: string | null | undefined, ...may: May[]): Promise<{ companyId: number; sourceId: number | null; may: May; keyId: number } | null> {
  if (!secret || !/^lado_[\w-]{32}$/.test(secret)) return null;
  const [key] = await db.update(keys).set({ usedAt: sql`now()` }).where(and(eq(keys.hash, fingerprint(secret)), inArray(keys.may, may))).returning({ companyId: keys.companyId, sourceId: keys.sourceId, may: keys.may, keyId: keys.id });
  return key ?? null;
}
