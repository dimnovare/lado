// A hosted database that goes to sleep and cuts its connections. Runs on a real Postgres only (LADO_TEST_PG).
import { execFile } from "node:child_process";
import { randomBytes } from "node:crypto";
import net from "node:net";
import { promisify } from "node:util";
import { sql } from "drizzle-orm";
import pg from "pg";
import { afterAll, describe, expect, it } from "vitest";
import type { Db } from "@/db/open";

const PG = process.env.LADO_TEST_PG, rest = (ms: number) => new Promise((r) => setTimeout(r, ms)), ends: (() => unknown)[] = [];
afterAll(async () => { for (const end of ends) await end(); });

/** Stands between LADO and the database. mute: the line is dead and nobody says so. cut: it is closed. */
async function line(cutFirstAfter = 0) {
  const to = new URL(PG!), pairs = new Set<[net.Socket, net.Socket]>(); let n = 0;
  const server = net.createServer((a) => {
    const b = net.connect(Number(to.port || 5432), to.hostname), pair: [net.Socket, net.Socket] = [a, b], first = !n++; let bytes = 0; pairs.add(pair);
    for (const s of pair) { s.on("error", () => {}); s.on("close", () => { pairs.delete(pair); a.destroy(); b.destroy(); }); }
    a.on("data", (d) => b.write(d)); b.on("data", (d) => { bytes += d.length; a.write(d); if (first && cutFirstAfter && bytes > cutFirstAfter) a.destroy(); });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const url = new URL(PG!); url.hostname = "127.0.0.1"; url.port = String((server.address() as net.AddressInfo).port); ends.push(() => { for (const [a] of pairs) a.destroy(); server.close(); });
  return { url, count: () => n, mute: () => { for (const [a, b] of pairs) { a.removeAllListeners("data"); b.removeAllListeners("data"); a.resume(); b.resume(); } }, cut: () => { for (const [a] of pairs) a.destroy(); } };
}
const openThere = async (url: URL) => { const { openHosted } = await import("../src/db/open"), db = openHosted(url.href); ends.push(() => (db as unknown as { $client: pg.Pool }).$client.end()); return db; };
const ask = async (db: Db) => ((await db.execute(sql`select 7 as n`)) as unknown as { rows: { n: number }[] }).rows[0].n;

describe.runIf(PG)("a database that falls asleep", () => {
  it("cuts resting connections, and LADO goes on", async () => {
    const l = await line(), db = await openThere(l.url); expect(await Promise.all([ask(db), ask(db), ask(db)])).toEqual([7, 7, 7]);
    l.cut(); await rest(200); expect(await ask(db)).toBe(7); l.cut(); expect(await db.transaction(async (tx) => ask(tx as unknown as Db)).catch(() => "cut in that very moment")).toBeTruthy(); await rest(100); expect(await ask(db)).toBe(7);
  });
  it("leaves dead lines behind that nobody has closed, and LADO does not wait on them", async () => {
    const l = await line(), db = await openThere(l.url); await Promise.all([ask(db), ask(db), ask(db)]); const before = l.count(); expect(before).toBeGreaterThan(1);
    await rest(1100); l.mute(); const t = performance.now(); expect(await Promise.all([ask(db), db.transaction(async (tx) => ask(tx as unknown as Db))])).toEqual([7, 7]); expect(performance.now() - t).toBeLessThan(4000);
  });
  it("breaks work in its first word and in the middle, and every connection comes back", async () => {
    const l = await line(), db = await openThere(l.url), pool = (db as unknown as { $client: pg.Pool }).$client; let broken = 0;
    for (let i = 0; i < 7; i++) { await ask(db); l.cut(); await db.transaction(async (tx) => ask(tx as unknown as Db)).catch(() => broken++); }
    for (let i = 0; i < 7; i++) await db.transaction(async (tx) => { await ask(tx as unknown as Db); l.cut(); await rest(20); await ask(tx as unknown as Db); }).catch(() => broken++);
    expect(broken).toBeGreaterThan(6); expect(pool.waitingCount).toBe(0); expect(await Promise.all(Array.from({ length: 9 }, () => ask(db)))).toEqual(Array(9).fill(7)); expect(pool.idleCount).toBe(pool.totalCount); expect(pool.totalCount).toBeLessThanOrEqual(5);
  });
  it("keeps a living connection", async () => { const l = await line(), db = await openThere(l.url); await ask(db); await rest(1100); await ask(db); await ask(db); expect(l.count()).toBe(1); });
  it("cuts the update of the tables, which starts again", async () => {
    const admin = new pg.Client({ connectionString: PG }), name = `cut_${randomBytes(5).toString("hex")}`; await admin.connect(); await admin.query(`create database ${name}`); await admin.end();
    for (const after of [1500, 4000]) {
      const l = await line(after); l.url.pathname = `/${name}`; const env = { ...process.env, DATABASE_URL: l.url.href, DATABASE_URL_UNPOOLED: l.url.href, VERCEL_ENV: "" };
      const { stdout } = await promisify(execFile)(process.execPath, ["scripts/migrate.mjs"], { env }); expect(stdout).toMatch(/up to date/); if (l.count() > 1) expect(stdout).toMatch(/trying again/); if (after === 1500) expect(l.count()).toBe(2);
    }
    const url = new URL(PG!); url.pathname = `/${name}`; expect(((await (await openThere(url)).execute(sql`select count(*)::int n from companies`)) as unknown as { rows: { n: number }[] }).rows[0].n).toBe(0);
  });
  it("a mistake in the address is told at once", async () => {
    const url = new URL(PG!); url.pathname = "/there_is_no_such_database"; const t = performance.now();
    await expect(promisify(execFile)(process.execPath, ["scripts/migrate.mjs"], { env: { ...process.env, DATABASE_URL: url.href, DATABASE_URL_UNPOOLED: url.href, VERCEL_ENV: "" } })).rejects.toThrow(/does not exist/); expect(performance.now() - t).toBeLessThan(8000);
  });
});
