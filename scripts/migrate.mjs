// Brings the hosted database up to date. Runs before the build of a new version; without DATABASE_URL there is nothing to do.
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";

const url = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
if (!url) console.log("no hosted database, nothing to bring up to date");
else if (process.env.VERCEL_ENV === "preview") console.log("a preview does not touch the tables of the live version");
else {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  await migrate(drizzle(client), { migrationsFolder: "drizzle" });
  await client.end();
  console.log("the hosted database is up to date");
}
