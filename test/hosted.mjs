// Walks through LADO the way it runs online: real Postgres, letters instead of codes on the screen, two companies that must not see each other.
// Needs a finished build and an empty Postgres:  LADO_TEST_PG=postgres://... node test/hosted.mjs
import { execFileSync, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import pg from "pg";
import { chromium } from "playwright-core";

const PORT = 3590, URL_ = `http://localhost:${PORT}`, wrong = [], ok = (what, yes) => { if (!yes) wrong.push(what); console.log(yes ? "ok   " : "WRONG", what); };
const base = new URL(process.env.LADO_TEST_PG), name = `h_${randomBytes(5).toString("hex")}`, admin = new pg.Client({ connectionString: base.href });
await admin.connect(); await admin.query(`create database ${name}`); await admin.end(); base.pathname = `/${name}`;
const LETTERS = path.join(os.tmpdir(), `${name}.txt`); fs.writeFileSync(LETTERS, "");
const env = { ...process.env, DATABASE_URL: base.href, DATABASE_URL_UNPOOLED: base.href, LADO_URL: URL_, BETTER_AUTH_SECRET: randomBytes(32).toString("hex"), RESEND_API_KEY: "test", LADO_ALARM_TO: "alarm@example.com", OPENAI_API_KEY: "", GOOGLE_CLIENT_ID: "", GOOGLE_CLIENT_SECRET: "", LETTERS };
execFileSync(process.execPath, ["scripts/migrate.mjs"], { env, stdio: "pipe" });
const server = spawn(process.execPath, ["--import", pathToFileURL(path.resolve("test/catch-letters.mjs")).href, "node_modules/next/dist/bin/next", "start", "-p", String(PORT), "-H", "localhost"], { env });
let log = ""; server.stdout.on("data", (d) => (log += d)); server.stderr.on("data", (d) => (log += d));
const browser = await chromium.launch({ channel: "chrome" }), db = new pg.Client({ connectionString: base.href }); await db.connect();
/** A page that is still being drawn answers 200 first and says afterwards that there is no such page. */
const nothing = async (r) => r.status() === 404 || /NEXT_HTTP_ERROR_FALLBACK;404/.test(await r.text());
const code = async (email) => { for (let i = 0; i < 40; i++) { const m = fs.readFileSync(LETTERS, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l)).filter((l) => l.to === email).at(-1); if (m) return m.subject.slice(0, 6); await new Promise((r) => setTimeout(r, 100)); } throw new Error("no letter"); };
const awake = (p) => p.waitForFunction(() => { const e = document.querySelector("details.account") ?? document.querySelector(".picks button"); return e && Object.keys(e).some((k) => k.startsWith("__reactProps")); });
const person = async (email, company) => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, permissions: ["clipboard-read", "clipboard-write"] }), p = await ctx.newPage(); p.setDefaultTimeout(8000);
  p.on("pageerror", (e) => wrong.push(`page error at ${p.url()}: ${e.message}`));
  await p.goto(`${URL_}/sign-in`); await awake(p); await p.getByRole("textbox").first().fill(email); await p.locator("form button").first().click();
  await p.locator("input[name=code]").waitFor(); ok(`${email}: the code is not on the screen`, !(await p.locator("[data-code]").count()));
  await p.locator("input[name=code]").fill(await code(email)); await p.waitForURL(/today|welcome/);
  if (company) { await p.waitForURL(/welcome/); await p.locator("input[name=name]").fill(company); await p.getByRole("button", { name: "Make the company" }).click(); await p.waitForURL(/today|settings\/start/); }
  return { ctx, p };
};
try {
  // Online before a database is connected: the front page is there, nobody can sign in, and nothing falls over.
  { const { DATABASE_URL: _, DATABASE_URL_UNPOOLED: __, ...bare } = env, at = `http://localhost:${PORT + 40}`, early = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(PORT + 40), "-H", "localhost"], { env: { ...bare, VERCEL: "1" }, stdio: "ignore" });
    try {
      for (let i = 0; i < 80; i++) { try { if ((await fetch(`${at}/api/health`)).ok) break; } catch {} await new Promise((r) => setTimeout(r, 250)); }
      const get = (p) => fetch(at + p, { redirect: "manual" }), door = await get("/sign-in"), text = await door.text(), all = [(await get("/")).status, (await get("/pricing")).status, door.status, (await get("/today")).status, (await get("/api/health?db=1")).status, (await get("/api/v1/loads")).status];
      ok(`without a database only the public pages open (${all.join(" ")})`, all.slice(0, 5).join(" ") === "200 200 200 307 503" && all[5] >= 401 && /not open yet|пока закрыт|ещё не открыт/i.test(text) && !/name="email"/.test(text));
    } finally { early.kill(); } }
  for (let i = 0; ; i++) { try { if ((await fetch(URL_)).ok) break; } catch {} if (i > 80) throw new Error("the server does not answer"); await new Promise((r) => setTimeout(r, 250)); }
  const front = await fetch(URL_), closed = await fetch(`${URL_}/today`, { redirect: "manual" });
  ok("nobody else's page can show LADO inside itself", /frame-ancestors 'self'/.test(front.headers.get("content-security-policy") ?? "") && front.headers.get("x-frame-options") === "SAMEORIGIN");
  ok("without signing in there is only the front page", closed.status === 307 && /sign-in/.test(closed.headers.get("location") ?? "")); ok("the front page has no practice line", !/practice version/i.test(await front.text()));
  ok("the door says that this is a trial", /practice data only|только учебные данные/.test(await (await fetch(`${URL_}/sign-in`)).text()));
  ok("programs need a key", (await fetch(`${URL_}/api/v1/loads`)).status === 401); { const prices = await (await fetch(`${URL_}/pricing`)).text(); ok("the agreed prices are shown, and nothing calls them a proposal", /149/.test(prices) && /€/.test(prices) && !/Only on this computer/.test(prices)); }

  const a = await person("ann@example.com", "Ann OÜ"), b = await person("bob@example.org", "Bob SIA");
  await a.p.goto(`${URL_}/give`); await awake(a.p); await a.p.setInputFiles("input[type=file]", { name: "loads.csv", mimeType: "text/csv", buffer: Buffer.from("Date;Order;Weight kg;Truck;From;To;Material\n03.12.2026;77-9310;22480;871 QZX;Tartu;Riga;OCC\n") });
  await a.p.waitForTimeout(1500); const last = a.p.getByRole("button", { name: /table|add|yes/i }).last(); if (/import|give/.test(a.p.url()) && (await last.count())) await last.click().catch(() => {}); await a.p.waitForTimeout(1500);
  const { rows } = await db.query("select l.id, l.kg, c.name from loads l join companies c on c.id = l.company_id"); ok("a table became a load of Ann", rows.length === 1 && rows[0].kg === 22480 && rows[0].name === "Ann OÜ");
  const load = rows[0]?.id ?? 1, own = await a.p.goto(`${URL_}/load/${load}`), other = await b.p.goto(`${URL_}/load/${load}`);
  ok("Ann sees it, Bob does not", own.status() === 200 && (await a.p.content()).includes("77-9310") && (await nothing(other)) && !(await b.p.content()).includes("77-9310"));
  ok("online the page for reading says 20 papers a day", /20 papers a day/.test(await (await a.ctx.request.get(`${URL_}/settings/reader`)).text()));
  // Every page a link leads to opens for Ann, and nothing of Ann stands on any of them for Bob.
  await db.query("insert into prefs (company_id, parts) select id, $1 from companies on conflict (company_id) do update set parts = excluded.parts", [JSON.stringify(["trucks", "deals", "invoices", "books", "stock"])]);
  const seen = new Set(["/today", "/money"]), bad = [], leaks = []; for (const at of seen) {
    if (seen.size > 120) break; const r = await a.ctx.request.get(URL_ + at, { maxRedirects: 3 }), type = r.headers()["content-type"] ?? ""; if (r.status() >= 400) bad.push(`${at} ${r.status()}`);
    if (/html/.test(type)) for (const [, to] of (await r.text()).matchAll(/href="(\/[^"#]*)"/g)) if (!/^\/(_next|api|icon|favicon|manifest)|^\/$/.test(to)) seen.add(to.replaceAll("&amp;", "&"));
    const his = await b.ctx.request.get(URL_ + at, { maxRedirects: 3 }); if (/77-9310|871 QZX|Ann OÜ/.test(await his.text())) leaks.push(at);
  }
  ok(`${seen.size} pages open ${bad.join(", ")}`, !bad.length && seen.has("/money/books") && seen.has("/deals")); ok(`Bob finds nothing of Ann ${leaks.join(", ")}`, !leaks.length);

  // Ann asks a colleague in, removes them, and the domain does not let them back.
  await db.query("insert into invites (company_id, email, role) select id, 'cat@example.com', 'look' from companies where name = 'Ann OÜ'");
  const c = await person("cat@example.com"); await c.p.goto(`${URL_}/load/${load}`); ok("an asked person sees the company", (await c.p.content()).includes("77-9310"));
  await db.query(`insert into parties (company_id, key, name, banks) select id, 'tartu', 'Tartu', '["EE471000001020145685"]'::jsonb from companies where name = 'Ann OÜ' on conflict do nothing`);
  await db.query(`update parties set banks = '["EE471000001020145685"]'::jsonb`); const shown = [], looks = await c.ctx.request.get(`${URL_}/settings/companies`);
  for (const at of seen) if (/EE471000001020145685/.test(await (await c.ctx.request.get(URL_ + at, { maxRedirects: 3 })).text())) shown.push(at);
  ok(`somebody who only looks gets no bank account from any page ${shown.join(", ")}`, looks.status() === 200 && !shown.length && (await db.query("select 1 from parties")).rowCount > 0);
  // Papers open for whoever approves invoices, and for nobody else, whatever they were taken for.
  const got = []; for (const [i, kind] of ["note", "invoice", "other"].entries()) { const { rows: [p] } = await db.query("insert into papers (company_id, load_id, kind, name, type, size, hash, settled) select company_id, id, $1, $1 || '.jpg', 'image/jpeg', 4, $1, true from loads where id = $2 returning id", [kind, load]); await db.query("insert into paper_files (paper_id, bytes) values ($1, $2)", [p.id, Buffer.from([255, 216, 255, i])]); for (const who of [a, c, b]) { const page = await who.ctx.request.get(`${URL_}/paper/${p.id}`); got.push((await who.ctx.request.get(`${URL_}/paper/${p.id}/file`)).status(), (await nothing(page)) ? 404 : page.status()); } }
  ok(`papers open only for the right people (${got.join(" ")})`, got.join(" ") === Array(3).fill("200 200 404 404 404 404").join(" "));
  const toPapers = await c.ctx.request.get(`${URL_}/papers`), theirSheet = await (await c.ctx.request.get(`${URL_}/load/${load}`)).text(), annSheet = await (await a.ctx.request.get(`${URL_}/load/${load}`)).text();
  ok("somebody who only looks is not led to papers either", (toPapers.url().endsWith("/no-right") || /NEXT_REDIRECT;[^"]*\/no-right/.test(await toPapers.text())) && !/invoice\.jpg|href="\/papers"/.test(theirSheet) && annSheet.includes("invoice.jpg"));
  await db.query("update companies set domain = 'example.com', domain_role = 'office' where name = 'Ann OÜ'");
  await a.p.goto(`${URL_}/settings/people`); await awake(a.p); await a.p.locator("button.trash[aria-label*=\"cat@\"]").first().click(); await a.p.waitForTimeout(400); const sure = a.p.getByRole("button", { name: /remove|take away|yes/i }).last(); if (await sure.count()) await sure.click().catch(() => {}); await a.p.waitForTimeout(800);
  ok("a removed person is noted", (await db.query("select 1 from outs where email = 'cat@example.com'")).rowCount === 1); const again = await c.p.goto(`${URL_}/load/${load}`); ok("a removed person stays outside", (await nothing(again)) || /welcome/.test(c.p.url()));

  // Many codes for one address
  const said = []; for (let i = 0; i < 12; i++) said.push((await fetch(`${URL_}/api/auth/email-otp/send-verification-otp`, { method: "POST", headers: { "content-type": "application/json", origin: URL_ }, body: JSON.stringify({ email: "dan@example.net", type: "sign-in" }) })).status);
  ok(`the flood of codes stops (${said.join(" ")})`, said.at(-1) === 429 && said.filter((s) => s === 200).length <= 10);
  ok("the server had no errors", !/⨯|Error:/.test(log.replace(/DeprecationWarning.*/g, "")) && (await db.query("select 1 from faults")).rowCount === 0);

  // The page for a watcher, and a fault: counted every time, told once, without the values
  const health = await (await fetch(`${URL_}/api/health?db=1`)).json(); ok("the health page answers", health.ok === true && (await fetch(`${URL_}/api/health`)).status === 200);
  await db.query("alter table yards rename to yards_away"); for (let i = 0; i < 3; i++) await a.ctx.request.get(`${URL_}/stock`); await db.query("alter table yards_away rename to yards"); await new Promise((r) => setTimeout(r, 500));
  const faults = (await db.query("select * from faults")).rows, told = fs.readFileSync(LETTERS, "utf8").trim().split("\n").map((l) => JSON.parse(l)).filter((l) => l.to === "alarm@example.com");
  ok(`a fault is counted and told once: ${faults.map((f) => `${f.n}x ${f.place} ${f.what}`).join(" | ")}`, faults.length > 0 && faults.some((f) => f.n >= 3) && told.length === faults.length && !/ann@|Ann OÜ|params/.test(JSON.stringify([faults, told]))); ok("afterwards the page opens again", (await a.ctx.request.get(`${URL_}/stock`)).status() === 200);

  // A copy of everything, loaded into an empty database
  const COPY = path.join(os.tmpdir(), `${name}.backup`), KEY = randomBytes(24).toString("hex"), run = (what, url, key = KEY, file = COPY) => { try { return execFileSync(process.execPath, ["scripts/backup.mjs", what, file], { env: { ...process.env, DATABASE_URL: url, DATABASE_URL_UNPOOLED: url, LADO_BACKUP_KEY: key }, stdio: "pipe" }).toString().trim(); } catch (e) { return `stopped: ${e.stderr.toString().trim()}`; } };
  const second = new URL(base), boss = new pg.Client({ connectionString: process.env.LADO_TEST_PG }); second.pathname = `/${name}_2`; await boss.connect(); await boss.query(`create database ${name}_2`); await boss.end();
  await db.query("insert into papers (company_id, name, type, size, hash) select id, 'a.jpg', 'image/jpeg', 3, 'h' from companies where name = 'Ann OÜ'"); await db.query("insert into paper_files (paper_id, bytes) select max(id), '\\xffd8ff' from papers");
  const saved = run("save", base.href); ok(saved, /^saved: \d+ rows/.test(saved)); const inside = fs.readFileSync(COPY); ok("nobody can read the copy without the key", !inside.includes("Ann") && !inside.includes("example.com"));
  ok("an unprepared database is refused", /stopped/.test(run("load", second.href))); execFileSync(process.execPath, ["scripts/migrate.mjs"], { env: { ...env, DATABASE_URL: second.href, DATABASE_URL_UNPOOLED: second.href }, stdio: "pipe" });
  ok("a wrong key opens nothing", /key does not fit/.test(run("load", second.href, "x".repeat(24)))); fs.writeFileSync(`${COPY}2`, Buffer.from(inside.map((x, i) => (i === inside.length >> 1 ? x ^ 1 : x)))); ok("a damaged copy is refused", /stopped/.test(run("load", second.href, KEY, `${COPY}2`)));
  const loaded = run("load", second.href); ok(loaded, /^loaded and compared: \d+ rows/.test(loaded)); ok("a database with data in it is left alone", /not empty/.test(run("load", second.href)));
  const back = new pg.Client({ connectionString: second.href }); await back.connect(); const kg = (await back.query("select l.kg from loads l join companies c on c.id = l.company_id where c.name = 'Ann OÜ'")).rows[0]?.kg, bytes = (await back.query("select encode(bytes, 'hex') h from paper_files order by paper_id desc limit 1")).rows[0]?.h; const made = (await back.query("insert into loads (company_id, ref) select id, 'new' from companies limit 1 returning id")).rows[0].id; await back.end();
  ok("the load, the paper and the next number are right", kg === 22480 && bytes === "ffd8ff" && made > load); for (const f of [COPY, `${COPY}2`]) fs.rmSync(f, { force: true });
} catch (e) { wrong.push(String(e)); console.log(String(e)); } finally { await browser.close(); await db.end(); server.kill(); fs.rmSync(LETTERS, { force: true }); }
if (wrong.length) console.log("\nWRONG:\n" + wrong.join("\n"), "\n", log.slice(-1500)); else console.log("\nall fine");
process.exit(wrong.length ? 1 : 0);
