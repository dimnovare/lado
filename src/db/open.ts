import fs from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { drizzle as hosted } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { strict } from "../../scripts/direct.mjs";
import * as schema from "./schema";

const connect = (client: PGlite) => drizzle(client, { schema });
export type Db = ReturnType<typeof connect>;

/** folder: where the data is kept, or "memory" for a test. */
export async function open(folder: string): Promise<Db> {
  if (folder !== "memory") fs.mkdirSync(folder, { recursive: true });
  const db = connect(folder === "memory" ? new PGlite() : new PGlite(path.join(folder, "pg")));
  await migrate(db, { migrationsFolder: path.join(process.cwd(), "drizzle") });
  if (folder === "memory") await db.insert(schema.companies).values([{ name: "Näidis OÜ", country: "EE" }, { name: "Paraugs SIA", country: "LV" }]);
  return db;
}

/** The hosted Postgres. Both speak the same language, so the rest of LADO does not know which one it is. Its tables are brought up to date by scripts/migrate.mjs before a new version goes live. */
export function openHosted(url: string): Db {
  const pool = new Pool({ connectionString: strict(url), max: 5, idleTimeoutMillis: 5000 });
  return hosted(pool, { schema }) as unknown as Db;
}
