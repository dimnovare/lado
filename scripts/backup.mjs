// A copy of the whole hosted database in one locked file, and the way back.
//   node scripts/backup.mjs save lado.backup    reads DATABASE_URL and changes nothing in it
//   node scripts/backup.mjs load lado.backup    fills an EMPTY database that scripts/migrate.mjs has made ready, then compares every table
// LADO_BACKUP_KEY locks and opens the file. Without it nobody can read the copy, so keep it apart from the copies.
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "node:crypto";
import fs from "node:fs";
import readline from "node:readline";
import { finished } from "node:stream/promises";
import { createGunzip, createGzip } from "node:zlib";
import pg from "pg";

const [what, file] = process.argv.slice(2), word = process.env.LADO_BACKUP_KEY ?? "", url = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
const stop = (why) => { console.error(why); process.exit(1); };
if (!["save", "load"].includes(what) || !file) stop("Say what to do: save or load, and the name of the file.");
if (word.length < 20) stop("LADO_BACKUP_KEY has to be at least 20 characters long.");
if (!url) stop("DATABASE_URL is missing.");
if (what === "save" && fs.existsSync(file)) stop("This file is there already. Give the copy another name.");

const MARK = Buffer.from("LADO1"), q = (t) => `"${t.replaceAll('"', '""')}"`, db = new pg.Client({ connectionString: url });
await db.connect();
await db.query("set timezone = 'UTC'");
const steps = async () => Number((await db.query("select count(*) n from drizzle.__drizzle_migrations")).rows[0].n);
/** Tables in the order in which they can be filled: what others point at comes first. */
async function tables() {
  const all = (await db.query("select tablename t from pg_tables where schemaname = 'public' order by 1")).rows.map((r) => r.t);
  const needs = (await db.query("select conrelid::regclass::text a, confrelid::regclass::text b from pg_constraint where contype = 'f' and connamespace = 'public'::regnamespace and conrelid <> confrelid")).rows.map(({ a, b }) => [a, b].map((t) => t.replace(/^"|"$/g, "")));
  const order = []; while (order.length < all.length) { const next = all.filter((t) => !order.includes(t) && needs.every(([a, b]) => a !== t || order.includes(b))); if (!next.length) throw new Error("the tables point at each other in a circle"); order.push(...next); }
  return order;
}
const print = async (t) => { const r = (await db.query(`select count(*) n, md5(coalesce(string_agg(h, '' order by h), '')) h from (select md5(row_to_json(x)::text) h from ${q(t)} x) y`)).rows[0]; return { n: Number(r.n), h: r.h }; };

async function save() {
  await db.query("begin isolation level repeatable read read only"); // one moment, also while people work
  const salt = randomBytes(16), iv = randomBytes(12), lock = createCipheriv("aes-256-gcm", scryptSync(word, salt, 32), iv), zip = createGzip(), part = `${file}.part`, out = fs.createWriteStream(part);
  out.write(Buffer.concat([MARK, salt, iv])); zip.pipe(lock).pipe(out, { end: false });
  const put = async (o) => { if (!zip.write(`${JSON.stringify(o)}\n`)) await new Promise((r) => zip.once("drain", r)); };
  const list = {}; for (const t of await tables()) list[t] = await print(t);
  await put({ at: new Date().toISOString(), steps: await steps(), list });
  for (const t of Object.keys(list)) {
    const heavy = (await db.query("select 1 from information_schema.columns where table_schema = 'public' and table_name = $1 and data_type = 'bytea'", [t])).rowCount, self = (await db.query("select 1 from information_schema.columns where table_schema = 'public' and table_name = $1 and column_name = 'id'", [t])).rowCount;
    await db.query(`declare c no scroll cursor for select row_to_json(x)::text r from ${q(t)} x${self ? " order by id" : ""}`);
    for (;;) { const { rows } = await db.query(`fetch ${heavy ? 4 : 500} from c`); if (!rows.length) break; await put({ t, rows: rows.map((r) => r.r) }); }
    await db.query("close c");
  }
  await db.query("commit"); zip.end(); await finished(lock); out.end(lock.getAuthTag()); await finished(out); fs.renameSync(part, file);
  console.log(`saved: ${Object.values(list).reduce((s, x) => s + x.n, 0)} rows of ${Object.keys(list).length} tables, ${Math.ceil(fs.statSync(file).size / 1024)} KB`);
}

async function load() {
  const size = fs.statSync(file).size, fd = fs.openSync(file, "r"), head = Buffer.alloc(33), tag = Buffer.alloc(16);
  fs.readSync(fd, head, 0, 33, 0); fs.readSync(fd, tag, 0, 16, size - 16); fs.closeSync(fd);
  if (!head.subarray(0, 5).equals(MARK)) throw new Error("This is not a copy made by LADO.");
  const order = await tables(); for (const t of order) if ((await print(t)).n) throw new Error("This database is not empty. A copy is only loaded into an empty one.");
  const open = createDecipheriv("aes-256-gcm", scryptSync(word, head.subarray(5, 21), 32), head.subarray(21)); open.setAuthTag(tag);
  const unzip = createGunzip(), bad = new Promise((_, no) => { for (const s of [open, unzip]) s.on("error", () => no(new Error("The key does not fit, or the file is damaged."))); }); bad.catch(() => {});
  fs.createReadStream(file, { start: 33, end: size - 17 }).pipe(open).pipe(unzip);
  await db.query("begin"); // all or nothing
  let list;
  await Promise.race([bad, (async () => {
    for await (const line of readline.createInterface({ input: unzip, crlfDelay: Infinity })) {
      const o = JSON.parse(line);
      if (o.list) { list = o.list; if (o.steps !== (await steps())) throw new Error(`This copy belongs to another version of LADO: ${o.steps} steps of the tables, here ${await steps()}.`); continue; }
      await db.query(`insert into ${q(o.t)} select * from json_populate_recordset(null::${q(o.t)}, $1::json)`, [`[${o.rows.join(",")}]`]);
    }
    if (!list) throw new Error("The copy is empty.");
    await finished(unzip, { writable: false }).catch(() => {});
  })()]);
  const wrong = []; for (const t of order) { const a = list[t], b = await print(t); if (a?.n !== b.n || a.h !== b.h) wrong.push(t); }
  if (wrong.length) throw new Error(`Not the same after loading: ${wrong.join(", ")}`);
  for (const { t, c } of (await db.query("select table_name t, column_name c from information_schema.columns where table_schema = 'public' and column_default like 'nextval(%'")).rows) await db.query(`select setval(pg_get_serial_sequence($1, $2), coalesce((select max(${q(c)}) from ${q(t)}), 0) + 1, false)`, [q(t), c]);
  await db.query("commit");
  console.log(`loaded and compared: ${Object.values(list).reduce((s, x) => s + x.n, 0)} rows of ${order.length} tables are the same`);
}

try { await (what === "save" ? save() : load()); await db.end(); } catch (e) { await db.query("rollback").catch(() => {}); await db.end().catch(() => {}); if (what === "save") fs.rmSync(`${file}.part`, { force: true }); stop(e.message); }
