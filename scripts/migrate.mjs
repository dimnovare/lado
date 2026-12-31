// Brings the hosted database up to date. Runs before the build of a new version; without DATABASE_URL there is nothing to do.
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";
import { direct } from "./direct.mjs";

/** The connection broke or was not there yet. A mistake in the tables themselves is something else and has to be seen at once. */
const cut = (e) => /^(08|57P|ECONN|ETIMEDOUT|EPIPE)/.test(e?.code ?? "") || /connection terminated|connection error|timeout expired/i.test(e?.message ?? "");

const url = direct();
if (!url) console.log("no hosted database, nothing to bring up to date");
else if (process.env.VERCEL_ENV === "preview") console.log("a preview does not touch the tables of the live version");
else for (let left = 4; ; left--) {
  const client = new pg.Client({ connectionString: url, connectionTimeoutMillis: 15_000 });
  client.on("error", () => {}); // what was asked at that moment fails by itself, below
  try {
    await client.connect();
    await migrate(drizzle(client), { migrationsFolder: "drizzle" }); // all or nothing, so a second try starts clean
    console.log("the hosted database is up to date");
    break;
  } catch (e) {
    // Neon's database goes to sleep when nobody asks. A connection made in that very second is cut.
    if (!left || !(cut(e) || cut(e?.cause))) throw e;
    console.log("the connection to the database was cut, trying again"); await new Promise((r) => setTimeout(r, 2000));
  } finally { await client.end().catch(() => {}); }
}
