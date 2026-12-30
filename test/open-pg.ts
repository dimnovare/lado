// Stands in for src/db/open.ts when the tests run on a real Postgres: every test file gets a new empty database, made ready by the same script that brings the hosted one up to date.
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import pg from "pg";
import { afterAll } from "vitest";
import { openHosted, type Db } from "../src/db/open";
import { companies } from "../src/db/schema";

export { openHosted, type Db };
export async function open(_: string): Promise<Db> {
  const base = process.env.LADO_TEST_PG!, name = `t_${randomBytes(6).toString("hex")}`, admin = new pg.Client({ connectionString: base });
  await admin.connect(); await admin.query(`create database ${name}`); await admin.end();
  const url = new URL(base); url.pathname = `/${name}`;
  execFileSync(process.execPath, ["scripts/migrate.mjs"], { env: { ...process.env, DATABASE_URL: url.href, DATABASE_URL_UNPOOLED: url.href }, stdio: "pipe" });
  const db = openHosted(url.href);
  await db.insert(companies).values([{ name: "Näidis OÜ", country: "EE" }, { name: "Paraugs SIA", country: "LV" }]);
  opened.push(db);
  return db;
}
const opened: Db[] = [];
afterAll(async () => { for (const db of opened) await (db as unknown as { $client: pg.Pool }).$client.end(); });
