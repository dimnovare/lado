import fs from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { drizzle as hosted } from "drizzle-orm/node-postgres";
import { Pool, type PoolClient, type PoolConfig, type QueryConfig } from "pg";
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

type Taken = (err: Error | undefined, client: PoolClient | undefined, done: (release?: Error | boolean) => void) => void;
/** Neon's database goes to sleep when nobody asks and cuts its connections. The server is paused between visits too and may not notice. So a connection that has rested gives a sign of life before it is used, and a dead one is replaced. */
class Living extends Pool {
  private rested = new WeakMap<PoolClient, number>(); private lent = new WeakMap<PoolClient, PoolClient["release"]>();
  constructor(config: PoolConfig) {
    super(config);
    // A connection was cut, at rest or in the middle of work. The pool lets it go, and the question that needed it fails by itself. Without these listeners the whole server would stop.
    this.on("error", () => {}); this.on("connect", (client) => client.on("error", () => this.lent.get(client)?.(true)));
    this.on("release", (_, client) => this.rested.set(client, Date.now()));
  }
  /** A broken connection comes back at once, by itself: a transaction that breaks at its first word never gives it back, and after five of those nobody would get one. Giving it back a second time does nothing. */
  private lend(client: PoolClient): PoolClient {
    const back = client.release; let out = true;
    client.release = (broken) => { if (!out) return; out = false; this.lent.delete(client); back(broken); };
    this.lent.set(client, client.release); return client;
  }
  private async take(): Promise<PoolClient> {
    for (let dead = false; ;) {
      const client = this.lend(await super.connect()), since = this.rested.get(client);
      if (since === undefined || Date.now() - since < 1000) return client;
      if (!dead) try { await client.query({ text: "select 1", query_timeout: 2000 } as QueryConfig); return client; } catch { dead = true; }
      client.release(true); // when one is dead, the others that rested are not asked any more
    }
  }
  override connect(): Promise<PoolClient>;
  override connect(taken: Taken): void;
  override connect(taken?: Taken): Promise<PoolClient> | void {
    if (!taken) return this.take();
    this.take().then((c) => process.nextTick(taken, undefined, c, c.release), (e) => process.nextTick(taken, e, undefined, () => {}));
  }
}

/** The hosted Postgres. Both speak the same language, so the rest of LADO does not know which one it is. Its tables are brought up to date by scripts/migrate.mjs before a new version goes live. */
export function openHosted(url: string): Db {
  return hosted(new Living({ connectionString: strict(url), max: 5, idleTimeoutMillis: 5000, connectionTimeoutMillis: 15_000 }), { schema }) as unknown as Db;
}
