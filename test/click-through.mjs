// Walks through LADO like a person: gives data in every way, answers the questions, sends loads, connects programs, in all languages.
// Needs a finished build. Parts that do not need each other run side by side, each with its own empty database and port.
//   npm run build && node test/click-through.mjs [part ...]
// The parts called russian also walk in Estonian: SAYS=et node test/click-through.mjs russian russian-papers russian-work russian-money weights
import { execFile, spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { chromium } from "playwright-core";

const IN = process.env.SAYS === "et" ? "et" : "ru";
const OWN = {
  ru: { name: "Русский", place: "Место погрузки", day: "Дата погрузки", on: "3 февраля 2027", add: "Внести", paper: "бумага", not: "Не сохранено: ", saved: "Сохранено.", leave: "Оставить как есть", there: "взвесили", at: /Вес у получателя/, limit: /изменена допустимая разница/ },
  et: { name: "Eesti", place: "Laadimiskoht", day: "Laadimise kuupäev", on: "3. veebruar 2027", add: "Lisa tabelisse", paper: "paber", not: "Salvestamata: ", saved: "Salvestatud.", leave: "Jäta nii", there: "kaaluti", at: /Kaal saaja juures/, limit: /muutis lubatud kaaluvahet/ },
}[IN];
const SHOTS = "shots", wrong = [], only = process.argv.slice(2);
if (!only.length) fs.rmSync(SHOTS, { recursive: true, force: true });
fs.mkdirSync(SHOTS, { recursive: true });
const browser = await chromium.launch({ channel: "chrome" });

/** who: the name of the company to begin with, "" for the practice company, null for nobody signed in. */
async function part(title, portOf, walk, env = {}, who = "Kontroll OÜ") {
  if (only.length && !only.includes(title)) return;
  const port = portOf + (IN === "et" ? 40 : 0), URL = `http://localhost:${port}`, DATA = `.data-check-${title}${IN === "et" ? "-et" : ""}`, began = Date.now();
  const ok = (what, yes) => { if (!yes) wrong.push(`${title}: ${what}`); console.log(yes ? "ok   " : "WRONG", `${title}: ${what}`); };
  fs.rmSync(DATA, { recursive: true, force: true });
  const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(port), "-H", "localhost"], { env: { ...process.env, OPENAI_API_KEY: "", OPENAI_BASE_URL: "", LADO_DATA: DATA, LADO_URL: URL, ...env }, stdio: ["ignore", "pipe", "pipe"] });
  let log = "", page;
  server.stdout.on("data", (d) => (log += d)); server.stderr.on("data", (d) => (log += d));
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, permissions: ["clipboard-read", "clipboard-write"] });
  try {
    for (let i = 0; ; i++) { try { if ((await fetch(URL)).ok) break; } catch {} if (i > 80) throw new Error("the server does not answer"); await new Promise((r) => setTimeout(r, 250)); }
  const open = async (width = 1280) => {
    const p = await ctx.newPage();
    p.setDefaultTimeout(8000);
    await p.setViewportSize({ width, height: 900 });
    p.on("pageerror", (e) => wrong.push(`page error at ${p.url()}: ${e.message}`));
    p.on("console", (m) => { if (m.type() === "error" && !/404|ERR_FAILED/.test(m.text()) && !(/status of 400/.test(m.text()) && p.url().endsWith("/sign-in"))) wrong.push(`console at ${p.url()}: ${m.text().slice(0, 300)}`); });
    return p;
  };
  page = await open();
  const h1 = async () => { await page.waitForFunction(() => !document.querySelector(".greys")); return page.locator("h1").first().innerText(); };
  const shot = (name, p = page) => p.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
  /** Opens a page and waits until it is awake, that is until its buttons work. */
  const awake = (p) => p.waitForFunction(() => { if (document.querySelector(".greys")) return false; const e = document.querySelector("details.account") ?? document.querySelector(".picks button"); return e && Object.keys(e).some((k) => k.startsWith("__reactProps")); });
  const go = async (path) => { const r = await page.goto(URL + path); await awake(page); return r; };
  const press = (name, o = {}, p = page) => p.getByRole("button", { name, ...o }).first().click();
  /** What is needed now and then stands behind three dots. */
  const more = async (item, within = page) => { await within.getByRole("button", { name: /^(More|Ещё|Veel)(:|$)/ }).first().click(); await page.getByRole("menuitem", { name: item }).first().click(); };
  /** The bin sign. Most things go at once and can be taken back; only what cannot come back asks first. */
  const bin = (what, within = page) => within.getByRole("button", { name: what }).first().click();
  const undo = async () => { await page.locator(".gone").getByRole("button", { name: /^(Undo|Отменить|Võta tagasi)/ }).click(); await page.locator(".gone .text-ok-ink").waitFor(); };
  /** In a list the row stays in its place, crossed out, with Undo where the bin was. */
  const answered = (does) => Promise.all([page.waitForResponse((r) => r.request().method() === "POST"), does()]);
  const toss = async (what, within = page) => { await answered(() => bin(what, within)); await within.locator(".is-away").first().waitFor(); };
  const untoss = async (within = page) => { await answered(() => within.locator(".is-away > button").first().click()); await page.waitForFunction(() => !document.querySelector(".is-away, .thrown")); };
  /** Leaves the place somebody types in, which is what saves it. */
  const away = () => page.evaluate(() => document.activeElement.blur());
  /** A page that is still being drawn answers 200 first and says afterwards that there is no such page. */
  const nothing = async (r) => r.status() === 404 || /NEXT_HTTP_ERROR_FALLBACK;404/.test(await r.text());
  const says = (text) => page.getByText(text).first().waitFor();
  const alert = (text) => page.getByRole("alert").filter({ hasText: text }).first().waitFor();
  /** Nothing may stick out sideways, everything to press must be big enough for a finger, and everything has a name. */
  const fits = async (name, p = page) => {
    await p.waitForFunction(() => !document.querySelector(".greys") && document.querySelector("h1"));
    const r = await p.evaluate(() => {
      // A row of pages may be longer than a phone when it rolls inside itself.
      const rolls = (e) => { for (let b = e.parentElement; b && b.tagName !== "MAIN"; b = b.parentElement) if (/auto|scroll/.test(getComputedStyle(b).overflowX) && b.getBoundingClientRect().right <= innerWidth + 1) return true; return false; };
      const main = "main a, main button, main summary, main select, main input:not([type=hidden]):not(.sr-only):not([type=radio]):not([type=checkbox]), main .choice";
      const ids = [...document.querySelectorAll("[id]")].map((e) => e.id);
      return {
        wide: document.documentElement.scrollWidth - innerWidth,
        out: [...document.querySelectorAll("main *")].filter((e) => { const b = e.getBoundingClientRect(); return b.width && b.right > innerWidth + 1 && !e.closest(".sr-only") && !rolls(e); }).slice(0, 3).map((e) => `${e.tagName}.${String(e.className).slice(0, 40)}`),
        small: [...document.querySelectorAll(main)].filter((e) => { const b = e.getBoundingClientRect(); return b.width && !e.closest("td") && b.height < 43.5 && !e.closest("p") && getComputedStyle(e, "::after").position !== "absolute"; }).map((e) => (e.textContent || e.name || e.tagName).slice(0, 30)),
        unnamed: [...document.querySelectorAll("a, button, select, input:not([type=hidden])")].filter((e) => e.offsetParent && !(e.textContent.trim() || e.ariaLabel || e.labels?.length || e.getAttribute("aria-labelledby") || e.querySelector("img[alt]")?.alt)).length,
        twice: ids.filter((x, i) => ids.indexOf(x) !== i),
        heads: document.querySelectorAll("h1").length,
        // The rules of a note are its background: a row that is not filled shows as a blue box.
        holes: [...document.querySelectorAll("main .note")].filter((n) => { const all = n.getBoundingClientRect(), rows = new Map(); for (const c of n.children) { const b = c.getBoundingClientRect(), y = Math.round(b.top); if (b.width) rows.set(y, Math.max(rows.get(y) ?? 0, b.right)); } return [...rows.values()].some((x) => x < all.right - 3); }).map((n) => n.textContent.slice(0, 30)),
      };
    });
    ok(`${name}: fits (${r.wide}) ${r.out.join(" ")}, big enough ${JSON.stringify(r.small)}, all named (${r.unnamed}), ids ${JSON.stringify(r.twice)}, one h1 (${r.heads}), no empty cell ${JSON.stringify(r.holes)}`, !r.holes.length && r.wide <= 0 && !r.out.length && !r.small.length && !r.unnamed && !r.twice.length && r.heads === 1);
  };

  /** Signs in with the code LADO shows on this computer, and makes a company or opens the practice one. */
  const enter = async (email, name, c = ctx) => {
    const p = c === ctx ? page : await c.newPage(); p.setDefaultTimeout(8000);
    await p.goto(`${URL}/sign-in`); await awake(p);
    // A code that was asked for a moment ago is still waited for: the page goes on where it stood.
    const other = p.getByRole("button", { name: "Use another address" }); if (await other.count()) await other.click();
    await p.locator("input[name=email]").fill(email); await p.locator("form button").first().click();
    const code = await p.locator("[data-code]").innerText(); await p.locator("input[name=code]").fill(code); await p.waitForURL(/today|welcome/);
    if (name === null) return p;
    await p.waitForURL(/welcome/); if (name) { await p.locator("input[name=name]").fill(name); await press("Make the company", {}, p); } else await press("Open a practice company", {}, p);
    await p.waitForURL(/today|settings\/start/); return p;
  };
  const russian = async () => { await page.locator("details.account summary").click(); await page.locator("details.account").getByRole("button", { name: OWN.name }).click(); await page.waitForFunction((l) => document.documentElement.lang === l, IN); await page.keyboard.press("Escape"); };
  const company = async (index) => { await page.locator("details.account summary").click(); await Promise.all([page.waitForResponse((r) => r.request().method() === "POST" && r.ok()), page.locator("details.account ul").first().getByRole("button").nth(index).click()]); await page.waitForTimeout(300); };
  if (who !== null) await enter("person@example.com", who);
    await walk({ URL, ctx, ok, open, awake, page, h1, shot, go, press, more, bin, undo, toss, untoss, nothing, away, says, alert, fits, enter, russian, company });
  } catch (e) {
    wrong.push(`${title} stopped: ${String(e.message ?? e).slice(0, 700)} ${String(e.stack).match(/click-through\.mjs:\d+/)?.[0] ?? ""}`);
    try { await page?.screenshot({ path: `${SHOTS}/stopped-${title}.png` }); } catch {}
  } finally { await ctx.close(); server.kill(); }
  if (/⨯|Error:/.test(log)) wrong.push(`${title}, server log: ${log.slice(-1200)}`);
  console.log(`     ${title}: ${Math.round((Date.now() - began) / 1000)} s`);
}

/** Every page at five widths next to each other: nothing sticks out, everything can be pressed, and no English is left. */
const widths = async (pages, { URL, open, shot, fits, ok }) => {
  await Promise.all([["wide", 1280], ["laptop", 1024], ["tablet", 768], ["phone", 390], ["small", 320]].map(async ([name, width]) => {
    const p = await open(width);
    for (const [where, path] of pages) {
      await p.goto(URL + path); await p.waitForFunction(() => !document.querySelector(".greys") && document.querySelector("h1"));
      if (name === "phone" || name === "wide" || (name === "tablet" && where === "loads")) await shot(`${IN}-${name}-${where}`, p);
      await p.evaluate(() => document.querySelectorAll("main details").forEach((d, i) => { if (i < 12) d.open = true; })); await p.waitForTimeout(80);
      await fits(`${IN} ${name} ${where}`, p);
      if (name === "phone" && ["sent", "send"].includes(where)) await shot(`${IN}-phone-${where}-open`, p);
      if (width === 390 && !["help", "annex", "cmr", "sale"].includes(where)) { const left = (await p.locator("body").innerText()).match(/\b(the|load|loads|your|you|save|weight|not|and|by)\b/i); ok(`${IN} ${where}: no English left ${left ?? ""}`, !left || (where === "match" && /load/i.test(left[0]))); }
    }
  }));
};

await Promise.all([
part("person", 3591, async ({ URL, ctx, ok, open, page, h1, shot, go, press, more, bin, undo, toss, untoss, nothing, away, says, alert, fits, enter, russian, company }) => {
  // Empty
  await go("/loads"); ok("starts empty", (await h1()) === "The table is empty"); await shot("empty"); await fits("empty");
  await go("/check"); ok("check without loads says so", (await h1()) === "The table is empty");
  await go("/settings"); await shot("flow-empty"); await fits("flow empty");
  await go("/settings/companies"); await fits("companies empty");

  // A file
  await go("/give"); await shot("give"); await fits("give");
  const drop = (name, body) => page.setInputFiles("input[type=file]", { name, mimeType: "text/csv", buffer: Buffer.from(body) });
  await drop("a.docx", "text"); await alert("cannot read this kind of file"); ok("refuses a Word file with a reason", true);
  await drop("a.csv", "Date;Netto\n"); await alert("nothing under them"); ok("refuses a table without loads", true);
  // More files arrive while the first one is still being read; and more than forty at once
  const dropMany = (lots) => page.evaluate(async (lots) => { for (const names of lots) { const d = new DataTransfer(); for (const n of names) d.items.add(new File([n.endsWith("csv") ? "Date;Netto\n" : "text"], n, { type: "text/plain" })); document.querySelector(".drop").dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: d })); await new Promise((r) => setTimeout(r, 30)); } }, lots);
  const listed = () => page.locator("main .rows li b.break-all").count();
  await go("/give"); await dropMany([["one.docx"], ["two.csv"]]); await page.waitForTimeout(1500); ok("files given while others are read are not lost", (await listed()) === 2, await listed());
  await go("/give"); await dropMany([Array.from({ length: 45 }, (_, i) => `n${i}.docx`)]); await page.waitForFunction(() => document.querySelectorAll("main .rows li b.break-all").length >= 40, null, { timeout: 15000 }); ok("no file of 45 is left out", (await listed()) === 45, await listed());
  await go("/give");
  await press("an Excel table"); await page.waitForURL(/give\/\d/); await shot("match"); await fits("match");
  ok("asks about one column only", (await page.getByText("Please check").count()) === 1);
  await page.reload(); await press("Yes, put"); await page.waitForURL(`${URL}/loads`);
  const first = await h1(); console.log("     ", first); await shot("loads"); await fits("loads");
  ok("30 loads, total row left out", await page.getByText("30 loads", { exact: true }).isVisible());

  // Questions about the loads, then about the companies
  await page.getByRole("link", { name: "Answer now" }).click(); await page.waitForURL(/check/);
  ok("asks for the unknown town first", (await h1()) === "Which country is Kivilinn in?"); await shot("ask-town"); await fits("ask");
  await press("Save"); await alert("did not understand"); ok("an empty answer is not taken", (await h1()).includes("Kivilinn"));
  await page.locator("main select").selectOption("EE"); await press("Save");
  await page.waitForFunction(() => !document.querySelector("h1").textContent.includes("Kivilinn")); await says("Saved"); ok("one answer closed all of that town, and says so", true);
  const seen = [];
  for (let i = 0; i < 12 && !(await h1()).startsWith("What do you know about") && !(await h1()).startsWith("Everything"); i++) {
    const q = await h1(); seen.push(q);
    if (q.includes("243")) { await shot("ask-heavy"); await press("24 350 kg", { exact: true }); }
    else if (q.includes("waste code")) { await shot("ask-code"); await page.locator("main input[name=value]").fill("paper"); await press("Save"); await alert("did not understand"); await press("15 01 02"); }
    else { await shot(`ask-${i}`); await page.locator("main input[name=value]").fill("412 bkt"); await press("Save"); }
    await page.waitForFunction((was) => document.querySelector("h1").textContent !== was, q);
  }
  ok(`asked: ${seen.join(" | ")}`, seen.length === 3);
  const firm = await h1(); ok(`then the companies: ${firm}`, firm.startsWith("What do you know about")); await shot("ask-company"); await fits("ask company");
  await press("Save"); await alert("Fill in at least one field"); ok("an empty card is not taken", true);
  await page.getByLabel("Registry code").fill("abc"); await press("Save"); await alert("did not understand"); ok("a wrong code is refused", (await h1()) === firm); await shot("ask-company-bad");
  await page.getByRole("link", { name: "Skip for now" }).click(); await page.waitForFunction((was) => document.querySelector("h1").textContent !== was, firm); ok("skipping goes to the next one", (await h1()) !== firm);

  // The list of companies closes nearly all of them
  await page.getByRole("link", { name: "Give the list" }).click(); await page.waitForURL(/companies/); await shot("companies"); await fits("companies");
  await press("Try a practice list"); await page.waitForURL(/give\/\d/); await shot("match-companies"); await fits("match companies");
  await press("Yes, save the companies"); await page.waitForURL(/companies/); await says("Complete"); ok("the list fills the cards", (await page.getByText("Complete").count()) >= 10);
  await page.locator("main details summary").first().click(); await page.getByLabel("Contact person").first().waitFor(); await shot("company-open"); await fits("company open");
  await go("/check"); const last = await h1(); ok(`one company is left: ${last}`, last.startsWith("What do you know about")); await shot("ask-last");
  for (const [label, v] of [["Registry code", "00000104"], ["Address", "Näidise 4, Kivilinn"], ["Contact person", "Tiit Näide"], ["Phone", "+372 000 0104"], ["E-mail", "tehas@example.com"]]) if (await page.getByLabel(label).count()) await page.getByLabel(label).fill(v);
  await press("Save"); await page.waitForFunction((was) => document.querySelector("h1").textContent !== was, last);
  for (let i = 0; i < 4 && (await h1()).startsWith("What do you know"); i++) { const was = await h1(); console.log("     ", was); for (const el of await page.locator("main form input").all()) { const n = await el.getAttribute("name"); await el.fill({ code: "00000109", address: "Näidise 9", contact: "Näide", phone: "+372 000 0109", email: "x@example.com" }[n]); } await press("Save"); await page.waitForFunction((w) => document.querySelector("h1").textContent !== w, was); }
  ok("everything is filled in", (await h1()) === "Everything is filled in"); await shot("done"); await fits("done");

  // Sending
  await page.getByRole("link", { name: "Next: send" }).click(); await page.waitForURL(/send/); await shot("send"); await fits("send");
  ok("five registers", (await page.locator("main summary h2").allInnerTexts()).join() === "PISTRIK,KOTKAS,APUS,DIWASS,PAKIS");
  const file = await ctx.request.get(`${URL}/send/kotkas.xlsx`); ok("an Excel file for KOTKAS", file.ok() && (await file.body()).subarray(0, 2).toString() === "PK");
  await page.locator("details.reg").filter({ hasText: "KOTKAS" }).locator("summary").first().click(); await page.locator("details.reg").filter({ hasText: "KOTKAS" }).getByRole("link").filter({ hasText: "Rīga" }).first().click(); await page.waitForURL(/load\/\d/);
  await shot("load"); await page.locator("summary").filter({ hasText: "KOTKAS" }).click(); await shot("load-open"); await fits("load");
  const kotkas = page.locator("details.copy").filter({ hasText: "KOTKAS" }), apus = page.locator("details.copy").filter({ hasText: "APUS" });
  ok("KOTKAS gets tonnes, APUS kilograms", (await kotkas.innerText()).includes("22.31") && (await apus.textContent()).includes("22310"));
  await kotkas.getByRole("button", { name: "Copy everything" }).click(); await kotkas.getByText("Copied").first().waitFor(); const clip = await page.evaluate(() => navigator.clipboard.readText()); ok(`copies everything: ${clip.split("\n").length} lines`, clip.includes("22.31") && clip.includes("Sender, registry code\t00000101") && clip.includes("Loading place\tTallinn"));
  await kotkas.locator("button.cell").first().click(); ok("copies one value", !(await page.evaluate(() => navigator.clipboard.readText())).includes("\n"));
  await page.getByLabel("Number KOTKAS gave you").fill("EE-1001"); await away(); await says("Sent, number EE-1001"); ok("number saved", true);
  ok("no bar before a change", (await page.locator(".just").count()) === 0); const leave = (id) => page.locator(id).blur();
  await page.locator("#wasteCode").fill("paper"); await leave("#wasteCode"); await says("Not saved: Waste code"); await shot("load-changed"); await fits("load changed"); ok("unreadable change refused, typed text kept", (await page.locator("#wasteCode").inputValue()) === "paper");
  await press("Undo"); ok("undo brings the old value back", (await page.locator("#wasteCode").inputValue()) === "15 01 01");
  await page.locator("#wasteCode").fill("150102"); await page.locator("#sender").click(); await page.locator("#sender").pressSequentially(" AS", { delay: 40 }); await page.locator(".just").getByText("15 01 01 to 15 01 02").waitFor(); await page.waitForFunction(() => document.querySelector("#wasteCode").value === "15 01 02"); const typing = await page.locator("#sender").inputValue(); ok("a cell saves itself, shown the usual way, and the next cell keeps what is being typed", typing.endsWith(" AS") && (await page.evaluate(() => document.activeElement.id)) === "sender"); await shot("load-saved");
  await page.locator("#sender").press("Enter"); await says(/Saved\. Sender/); ok("Enter saves too and stays in the cell", (await page.evaluate(() => document.activeElement.id)) === "sender"); await press("Put back"); await page.waitForFunction((v) => document.querySelector("#sender").value === v, typing.slice(0, -3)); ok("Put back brings the old value", true); await page.reload(); await page.waitForTimeout(400); ok("and it is really kept", (await page.locator("#sender").inputValue()) === typing.slice(0, -3) && (await page.locator("#wasteCode").inputValue()) === "15 01 02");
  await page.locator("details.copy > summary").filter({ hasText: "Changes" }).click(); await page.getByRole("button", { name: "Put back: Waste code" }).click(); await page.waitForFunction(() => document.querySelector("#wasteCode").value === "15 01 01"); ok("a change is put back from the list of changes", true); await page.locator("#wasteCode").fill("150102"); await page.route("**/load/**", (r) => (r.request().method() === "POST" ? r.abort() : r.continue())); await leave("#wasteCode"); await says("Not saved, there is no connection"); ok("without a connection the text stays", (await page.locator("#wasteCode").inputValue()) === "150102"); await page.unroute("**/load/**"); await press("Try again"); await says("15 01 01 to 15 01 02");
  await go("/load/new"); await shot("new"); await press("Add to the table"); await says("Fill in at least one field"); ok("an empty load is refused", true);
  await page.locator("#date").fill("2 feb 2027"); await page.locator("#kg").fill("90"); await page.locator("#fromPlace").fill("Tartu"); await press("Add to the table"); await page.waitForURL(/load\/\d/); ok("a load by hand", (await page.locator("#fromCountry").inputValue()) === "EE" && (await page.locator("#date").inputValue()) === "02.02.2027" && (await page.locator("#kg").inputValue()) === "90"); await shot("load-waits");

  // PAKIS: a load inside Estonia with packaging, the recovery code, the file
  await go("/settings/out/pakis"); await fits("pakis"); for (const el of await page.locator("main select").all()) await el.selectOption({ index: 3 }); await says("Saved"); await shot("out-pakis");
  await go("/send"); await page.locator("details.reg").filter({ hasText: "PAKIS" }).locator("summary").first().click(); await shot("send-pakis"); await fits("send pakis");
  const pakis = await ctx.request.get(`${URL}/send/pakis-2027.csv`); ok("the PAKIS file", pakis.ok() && (await pakis.text()).startsWith("\ufeffTõendi number;Aasta;"));

}),

part("exchange", 3592, async ({ URL, ctx, ok, open, page, h1, shot, go, press, more, bin, undo, toss, untoss, nothing, away, says, alert, fits, enter, russian, company }) => {
  await go("/give"); await press("an Excel table"); await page.waitForURL(/give\/\d/); await press("Yes, put"); await page.waitForURL(`${URL}/loads`);
  await go("/settings/companies"); await press("Try a practice list"); await page.waitForURL(/give\/\d/); await press("Yes, save the companies"); await page.waitForURL(/companies/); await says("Complete");
  // The same file again, pasted cells, PDF
  await go("/give"); await press("an Excel table"); await page.waitForURL(/give\/\d/); ok("remembers the explained column", (await page.getByText("Please check").count()) === 0);
  await press("Yes, put"); await page.waitForURL(`${URL}/loads`); await go("/give"); ok("the same file again adds nothing", await page.getByText("0 new, 30 already in the table").isVisible()); await shot("give-used");
  await press("a PDF"); await page.waitForURL(/give\/\d/); await shot("match-pdf"); await fits("match pdf"); await press("Yes, put"); await page.waitForURL(`${URL}/loads`); await go("/give"); ok("five loads from the PDF", await page.getByText("5 new", { exact: false }).first().isVisible());
  await go("/give/paste"); await shot("paste"); await fits("paste"); await page.locator("textarea").fill("hello"); await press("Read the table"); await alert("No headings"); ok("refuses a text that is no table", true);
  await page.locator("textarea").fill("Date\tOrder no\tFrom\tTo\tWeight\n10.02.2027\tP1\tTartu\tNarva\t21,5\n11.02.2027\tP2\tTartu\tNarva\t22,5"); await press("Read the table"); await page.waitForURL(/give\/\d/); await shot("match-paste"); await fits("match paste");
  const same = (label) => page.locator(".note, .cell").getByLabel(label, { exact: true }).first();
  await same("Waste code").fill("paper"); await press("Yes, put"); await says("did not understand the red fields"); ok("a wrong common value is refused", true); await shot("match-same-bad");
  await same("Waste code").fill("150101"); await same("Sender").fill("Näidis Paber OÜ"); await press("Yes, put"); await page.waitForURL(`${URL}/loads`); await go("/loads?find=p1"); ok("common values fill the pasted loads", (await page.locator("tbody").innerText()).includes("Näidis Paber OÜ"));

  // Google Sheets: only what works without the network
  await go("/give/google"); await shot("google"); await fits("google"); await page.locator("main input").fill("https://example.com/table"); await press("Open the sheet"); await says("not a link to a Google sheet"); ok("refuses another address", true); await shot("google-bad");

  // Settings
  await go("/settings"); await shot("flow"); await fits("flow"); ok("ways in and out are listed", (await page.locator(".slips-in li").count()) === 5 && (await page.locator(".slips-out li").count()) === 8);
  await page.locator(".slips-in a").first().click(); await page.waitForURL(/settings\/in/); await page.locator("#way").fill("My own list"); await says("Every change is saved by itself"); await shot("way"); await fits("way"); await away(); await says("Saved"); await go("/settings"); ok("a way in gets another name", await page.getByText("My own list").isVisible());
  await page.locator(".slips-in a").filter({ hasText: "Copied cells" }).first().click(); await page.waitForURL(/settings\/in/); await bin(/^Forget this way in/); await says("Its loads stay in the table"); await shot("way-forget"); await press("Yes, forget it"); await page.waitForURL(`${URL}/settings`); await go("/loads?find=p1"); ok("forgetting a way keeps its loads", (await page.locator("tbody tr").count()) >= 1);
  await go("/settings/out/apus"); await fits("apus"); await page.getByRole("radio").nth(1).check(); await says("Saved"); await page.getByRole("checkbox").first().check(); await says("1 of 4 done"); await page.reload(); ok("choices for APUS stay", (await page.getByRole("radio").nth(1).isChecked()) && (await page.getByRole("checkbox").first().isChecked())); await shot("out-apus");
  await go("/settings/out/kotkas"); await shot("out-kotkas"); await fits("kotkas"); await page.getByRole("radio").last().check(); await says("Saved"); await go("/send"); ok("a register that is not used says so", await page.getByText("Not used").isVisible()); await go("/settings/out/kotkas"); await page.getByRole("radio").first().check(); await says("Saved");

  // Keys and programs
  await go("/settings/programs"); await shot("keys-empty"); await fits("keys"); await press("Make the key"); await says("Write who will use it"); ok("a key needs a name", true);
  const key = async (kind, name) => { await page.getByRole("radio").nth(kind).check(); await page.locator("#who").fill(name); await press("Make the key"); const secret = await page.locator("main code").innerText(); await shot(`key-${kind}`); await press("I have copied it"); return secret; };
  const link = await key(0, "Office Excel"), giver = await key(1, "Weighbridge"), taker = await key(2, "Bookkeeping");
  await shot("keys"); await fits("keys full"); await go("/settings/programs/help"); await shot("help"); await fits("help");
  const live = await fetch(link), csv = await live.text(); ok(`the live table: ${csv.trim().split("\r\n").length - 1} loads`, live.ok && csv.includes("2027-02-10") && live.headers.get("content-type").startsWith("text/csv"));
  const api = (path, secret, method = "GET", body) => fetch(`${URL}/api/v1${path}`, { method, headers: { ...(secret && { authorization: `Bearer ${secret}` }), "content-type": "application/json" }, body: body && (typeof body === "string" ? body : JSON.stringify(body)) });
  const box = { date: "2027-02-20", ref: "API-1", fromPlace: "Tartu", toPlace: "Rīga", toCountry: "LV", kg: 23400, wasteCode: "150101" };
  ok("a program gives a load", JSON.stringify(await (await api("/loads", giver, "POST", { loads: [box] })).json()).startsWith('{"added":1')); ok("the same load is known", (await (await api("/loads", giver, "POST", { loads: [box] })).json()).known === 1);
  const bad = await api("/loads", giver, "POST", { loads: [{ ...box, ref: "API-2" }, { kg: "many" }] }); ok("one wrong value and nothing is saved", bad.status === 422 && (await bad.json()).faults[0].load === 1);
  ok("doors stay closed without the right key", (await Promise.all([api("/loads", null), api("/loads", giver), api("/loads", taker, "POST", { loads: [box] }), api("/loads", "lado_x")])).every((r) => r.status === 401) && (await fetch(`${URL}/live/${giver}`)).status === 404);
  ok("text that is not JSON", (await api("/loads", giver, "POST", "{oops")).status === 400); ok("too much at once", (await api("/loads", giver, "POST", `"${"x".repeat(1100000)}"`)).status === 400);
  const all = (await (await api("/loads", taker)).json()).loads, ready = (await (await api("/loads?register=APUS&step=ready", taker)).json()).loads; ok(`a program takes ${all.length} loads, ${ready.length} ready for APUS`, all.length > ready.length && ready.length > 5 && !all.some((l) => l.ref === "API-2") && !!ready[0].companies.receiver.code);
  ok("and writes the number back", (await api(`/loads/${ready[0].id}/records/APUS`, taker, "PUT", { number: "LV-77" })).ok && (await api(`/loads/99999/records/APUS`, taker, "PUT", { number: "1" })).status === 404 && (await api(`/loads/${ready[0].id}/records/APUS`, taker, "PUT", {})).status === 422);
  await go(`/load/${ready[0].id}`); ok("the number is on the load", await page.getByText("Sent, number LV-77").isVisible()); ok("the description opens", (await (await api("/openapi.json")).json()).openapi === "3.1.0");
  await go("/settings/programs"); await bin(/^Take the key away/); await says("stops working"); await page.screenshot({ path: `${SHOTS}/key-away.png` }); await press("Yes, take it away"); await page.waitForFunction(() => document.querySelectorAll("main ul.rows > li").length === 2); ok("a key taken away opens nothing", [await fetch(link), await api("/loads", giver, "POST", { loads: [box] }), await api("/loads", taker)].filter((r) => !r.ok).length === 1);

  // The table
  await go("/loads?find=riga+paraugs"); ok("search", (await page.locator("tbody tr").count()) > 5); await go("/loads?find=zzz"); ok("a search that finds nothing says what was looked for", await page.getByText("Nothing found for “zzz”").isVisible()); await go("/loads?find=parugs"); await page.getByRole("button", { name: /^Did you mean “Paraugs/i }).click(); await page.waitForFunction(() => document.querySelectorAll("tbody tr").length > 2); ok("a slip of the finger is understood", true);
  // The search in the head of the page: any alphabet, only the keyboard, and in the list while somebody types
  await go("/today"); await page.keyboard.press("Control+k"); await page.keyboard.type("рига"); await page.waitForFunction(() => document.querySelectorAll(".finder-hit").length > 3); await shot("finder"); ok("the search finds a town typed in Russian", (await page.locator(".finder-hit").first().innerText()).includes("Rīga")); await page.keyboard.press("ArrowDown"); await page.keyboard.press("Enter"); await page.waitForURL(/\/load\/\d/); ok("and opens it with the keyboard", (await page.locator("dialog[open]").count()) === 0);
  await go("/today"); await page.keyboard.press("Control+k"); const found = () => page.locator(".finder-hit").allInnerTexts(); await page.keyboard.type("riga"); await page.waitForFunction(() => document.querySelectorAll(".finder-hit").length > 3 && !document.querySelector(".finder-wait")); const before = (await found()).length;
  await page.route("**/api/find**", async (r) => { await new Promise((x) => setTimeout(x, 1200)); await r.continue().catch(() => {}); }); await page.keyboard.type(" w"); await page.waitForTimeout(80); const left = await found(); ok(`while it looks only what still fits stays: ${before} to ${left.length}`, left.length < before && left.every((x) => /w/i.test(x))); await says(left.length ? "Looking for more…" : "Looking…"); await shot("finder-looks"); await page.waitForFunction(() => !document.querySelector(".finder-wait")); await page.unroute("**/api/find**");
  await go("/loads"); await page.locator(".find-box input").pressSequentially("riga", { delay: 50 }); await page.waitForURL(/find=riga/); await page.waitForFunction(() => { const n = document.querySelectorAll("tbody tr").length; return n > 5 && n < 30; }); ok("a list follows while somebody types", (await page.locator(".find-box input").inputValue()) === "riga"); await page.locator(".find-box button").click(); await page.waitForURL((u) => !u.search); ok("and the cross empties it", true);
  const xlsx = await ctx.request.get(`${URL}/table.xlsx`); ok("table to download", xlsx.ok() && (await xlsx.body()).subarray(0, 2).toString() === "PK");
  for (const path of ["/load/99999", "/settings/in/99999", "/settings/out/nothing", "/send/nothing.xlsx", "/send/pakis-2020.csv"]) ok(`${path} says there is nothing`, await nothing(await ctx.request.get(URL + path)));

  // The other company
  await go("/loads"); await go("/settings"); const way = await page.locator(".slips-in a").first().getAttribute("href"); await go("/loads"); const saved = await page.locator("tbody a").first().getAttribute("href");
  await page.locator("details.account summary").click(); await page.getByRole("link", { name: "One more company" }).click(); await page.waitForURL(/welcome/); await fits("one more company"); await page.locator("input[name=name]").fill("Teine OÜ"); await press("Make the company"); await page.waitForURL(/settings\/start/); await go("/loads"); ok("the other company sees none of it", (await h1()) === "The table is empty"); ok("nor opens it", (await nothing(await go(saved))) && (await nothing(await go(way)))); await go("/settings/programs"); ok("nor sees the keys", await page.getByText("No program has a key yet").isVisible());
  await go("/loads"); await company(0); await page.locator("tbody").waitFor();

}),

part("russian", 3593, async ({ URL, ctx, ok, open, awake, page, h1, shot, go, press, more, bin, undo, toss, untoss, nothing, away, says, alert, fits, enter, russian, company }) => {
  await go("/give"); await press("an Excel table"); await page.waitForURL(/give\/\d/); await press("Yes, put"); await page.waitForURL(`${URL}/loads`);
  await go("/settings/companies"); await press("Try a practice list"); await page.waitForURL(/give\/\d/); await press("Yes, save the companies"); await page.waitForURL(/companies/); await says("Complete");
  await go("/loads?find=riga"); const sent = await page.locator("tbody a").first().getAttribute("href"); await go(sent); await page.locator("details.copy summary").first().click(); await page.getByLabel(/^Number .* gave you/).first().fill("EE-1"); await away(); await says("Sent, number EE-1");
  await go("/settings/programs"); await page.locator("#who").fill("Excel"); await press("Make the key"); await press("I have copied it"); await go("/settings"); const way = await page.locator(".slips-in a").first().getAttribute("href"); await go("/loads");
  // Russian, at four widths next to each other
  await russian(); { const p = await open(360); await p.goto(URL + "/"); await awake(p); for (const width of [390, 360, 320]) { await p.setViewportSize({ width, height: 700 }); await p.waitForTimeout(60); ok(`the front page fits ${width} for somebody who is in`, await p.evaluate(() => innerWidth - document.querySelector(".site-top .btn").getBoundingClientRect().right >= 8 && document.documentElement.scrollWidth <= innerWidth)); } await shot("front-in", p); await p.close(); }
  await go("/load/new"); await page.getByLabel(OWN.place).first().fill("Новое место"); await page.getByLabel(OWN.day).fill(OWN.on); await press(OWN.add); await page.waitForURL(/load\/\d/); const ruLoad = new globalThis.URL(page.url()).pathname;
  await go("/give"); await press("Excel"); await page.waitForURL(/give\/\d/); const match = new globalThis.URL(page.url()).pathname;
  const pages = [["loads", "/loads"], ["give", "/give"], ["paste", "/give/paste"], ["google", "/give/google"], ["match", match], ["check", "/check"], ["load", ruLoad], ["sent", sent], ["send", "/send"], ["flow", "/settings"], ["way", way], ["companies", "/settings/companies"], ["pistrik", "/settings/out/pistrik"], ["pakis", "/settings/out/pakis"], ["kotkas", "/settings/out/kotkas"], ["keys", "/settings/programs"], ["help", "/settings/programs/help"]];
  await widths(pages, { URL, open, shot, fits, ok });
  const phone = await open(360); await phone.goto(URL + sent); await phone.locator("#wasteCode").fill(OWN.paper); await phone.locator("#wasteCode").blur(); await phone.getByText(OWN.not).first().waitFor(); await fits("a refused cell on a phone", phone); await phone.locator("#truck").fill("123 ABC"); await phone.locator("#truck").blur(); await phone.locator(".just").getByText(OWN.saved, { exact: true }).waitFor(); await fits("a saved cell on a phone", phone); await phone.screenshot({ path: `${SHOTS}/russian-phone-saved.png` });
}),

part("papers", 3594, async ({ URL, ctx, ok, open, page, h1, shot, go, press, more, bin, undo, toss, untoss, nothing, away, says, alert, fits, enter, russian, company }) => {
  const photo = fs.readFileSync("samples/practice-note.jpg"), note = JSON.parse(fs.readFileSync("samples/practice-note.json", "utf8")).values;
  const give = (...files) => page.setInputFiles("input[type=file]", files.map(([name, buffer, mimeType = "image/jpeg"]) => ({ name, mimeType, buffer: Buffer.from(buffer) })));
  /** The same picture with another spot on it. LADO makes photos smaller, so other bytes at the end would not be enough. */
  await go("/loads"); const spots = await page.evaluate(async (url) => { const img = new Image(); img.src = url; await img.decode(); return [0, 1, 2, 3, 4].map((n) => { const c = document.createElement("canvas"); c.width = img.width; c.height = img.height; const g = c.getContext("2d"); g.drawImage(img, 0, 0); g.fillRect(20 + n * 40, 20, 30, 30); return c.toDataURL("image/jpeg", 0.8).split(",")[1]; }); }, `data:image/jpeg;base64,${photo.toString("base64")}`);
  const other = (n) => Buffer.from(spots[n], "base64");
  const changed = (was) => page.waitForFunction((w) => document.querySelector("h1").textContent !== w, was);

  // Where to start
  await go("/settings/start"); await shot("start"); await fits("start");
  for (const name of ["Takes waste in", "Transports waste"]) await page.getByLabel(name).check();
  for (const name of ["Excel tables", "Scales with a program", "Paper notes and scans"]) await page.getByLabel(name).check();
  await says("Let the scale program save its report"); await page.waitForTimeout(500); await page.reload(); ok("the answers about the company stay", (await page.getByLabel("Scales with a program").isChecked()) && (await page.getByLabel("Takes waste in").isChecked())); await shot("start-plan"); await fits("start plan");

  // A paper before there is any load
  await go("/papers"); await shot("papers-empty"); await fits("papers empty");
  await go("/give"); await press("a photo of a transport note"); await page.waitForURL(/paper\/\d/); ok("the first paper of all is a new load", (await h1()) === "It is a new load"); ok("and says how far it has come", (await page.locator(".steps [aria-current]").count()) === 1); await shot("paper-new"); await fits("paper new");
  await go("/check"); ok("papers come first among the questions", (await h1()) === "It is a new load"); await shot("check-paper"); await fits("check paper");

  // The table comes, and with it load 5103 with another weight
  await go("/give"); await press("an Excel table"); await page.waitForURL(/give\/\d/); await press("Yes, put"); await page.waitForURL(`${URL}/loads`);
  await go("/check"); ok("now the paper has found its load, and a weight differs", (await h1()) === "Is this right?" && (await page.locator("fieldset legend").innerText()) === "Weight: which is right?"); await shot("paper-right"); await fits("paper right");
  await press("Yes, this is right"); await alert("Choose which one is right"); ok("a different value has to be chosen", true);
  await page.getByRole("radio").first().check(); await press("Yes, this is right"); await changed("Is this right?");
  await go("/loads?find=5103"); const at = await page.locator("tbody a").first().getAttribute("href"); await go(at);
  ok("the paper's values are in the table", (await page.locator("#kg").inputValue()).replace(/\s/g, "") === "18460" && (await page.locator("#gross").inputValue()).replace(/\s/g, "") === "33480" && (await page.locator("#ticket").inputValue()) === "W-0117"); await page.locator("details.copy > summary").filter({ hasText: "Changes" }).click(); await page.locator("details[open]").getByText("from a paper").first().waitFor(); await shot("paper-load"); await fits("load with paper");
  await page.locator("#papers a.row").click(); await page.waitForURL(/paper\/\d/); ok("a settled paper is only shown", (await h1()) === "Transport note (CMR)"); await shot("paper-settled"); await fits("paper settled");

  // Scales: full less empty is another weight
  await go(at); await page.locator("#tare").fill("14 000"); await page.locator("#tare").blur(); await says("Saved."); await go(`/check?load=${at.split("/").pop()}`);
  ok("the scales are asked about", /^Is 18\s460 kg right\?$/.test(await h1()) && (await page.getByText("The scales say something else").isVisible())); await shot("ask-scales"); await fits("ask scales"); const heavy = await h1(); await press(/^19\s480 kg$/); await changed(heavy);

  // Papers to print
  await go(`${at}/annex`); await shot("annex"); await fits("annex"); await page.getByLabel("Recovery operation").fill("R3"); await page.getByLabel("Basel or EU waste code").fill("EU3011"); await page.getByLabel("Countries on the way").fill("LV"); await away(); await says("Saved"); await says("does not say on which line"); ok("the extra answers are on Annex VII", (await page.locator(".a4").innerText()).includes("EU3011") && (await page.locator(".a4").innerText()).includes("19,48")); await shot("annex-filled");
  const pages = async (p) => ((await p.pdf({ preferCSSPageSize: true })).toString("latin1").match(/\/Type ?\/Page\b/g) ?? []).length;
  fs.writeFileSync("shots/annex.pdf", await page.pdf({ preferCSSPageSize: true })); const sheets = await pages(page); ok(`Annex VII is ${sheets} sheet(s) from the printer`, sheets === 1);
  await go(`${at}/cmr`); await shot("cmr"); await fits("cmr"); const cmr = await pages(page); fs.writeFileSync("shots/cmr.pdf", await page.pdf({ preferCSSPageSize: true })); ok(`CMR is ${cmr} sheet(s)`, cmr === 1);

  // Own rules, from an answer and by hand
  await go("/settings/rules"); await shot("rules-empty"); await fits("rules empty"); await page.locator("input[name=value]").fill("Cardboard"); await page.locator("input[name=thenValue]").fill("paper"); await press("Save the rule"); await says("did not understand the red field"); await page.locator("input[name=thenValue]").fill("15 01 01"); await press("Save the rule"); await says("Saved"); await page.locator("main ul.rows li").first().waitFor(); ok("a rule made by hand", (await page.locator("main ul.rows li").count()) === 1); await shot("rules"); await fits("rules");
  for (let i = 0; i < 12 && !(await h1()).includes("waste code"); i++) await go(`/check?n=${i}`);
  ok(`a question with the offer of a rule: ${await h1()}`, await page.getByRole("checkbox").isVisible()); await page.getByRole("checkbox").check(); await shot("ask-always"); const was = await h1(); await page.locator("main button.btn").first().click(); await changed(was); await go("/settings/rules"); ok("the answer became a rule", (await page.locator("main ul.rows li").count()) === 2);
  const rules = () => page.locator("main ul.rows > li:not(.is-away)").count(), ruleOne = await page.locator("main ul.rows > li").first().innerText(); await toss(/^Throw away/); ok("a rule thrown away stays crossed out", (await rules()) === 1 && (await page.locator("main ul.rows > li").count()) === 2); await shot("rules-away"); await fits("rules away"); await page.waitForTimeout(600); await untoss(); ok("a rule thrown away by mistake comes back to its place", (await rules()) === 2 && (await page.locator("main ul.rows > li").first().innerText()).split("\n")[0] === ruleOne.split("\n")[0]); await page.waitForTimeout(600); await toss(/^Throw away/); await go("/settings/rules"); ok("a rule can be removed", (await rules()) === 1);

  // The reading service. Here a small stand-in answers, not the real one.
  await go("/settings/reader"); ok("the page says how many papers a day", await page.getByText("Up to 200 papers a day").isVisible()); ok("reading is off until somebody agrees", await page.getByText("Off", { exact: true }).isVisible()); await shot("reader"); await fits("reader");
  const calls = [];
  const service = http.createServer((req, res) => { let body = ""; req.on("data", (d) => (body += d)); req.on("end", () => { calls.push({ url: req.url, key: req.headers.authorization, body: JSON.parse(body) }); setTimeout(() => { res.setHeader("content-type", "application/json"); res.end(JSON.stringify({ status: "completed", output: [{ type: "message", content: [{ type: "output_text", text: JSON.stringify({ kind: "note", ...Object.fromEntries(Object.entries(note).map(([k, v]) => [k, { ...v, sure: true }])), ref: { value: "5104", quote: "No 5104", sure: true }, ticket: { value: null, quote: null, sure: false }, trailer: { value: "101 XYZ", quote: "101 X?Z", sure: false } }) }] }] })); }, 1500); }); }).listen(3611, "localhost");
  await go("/give"); await give(["IMG_0001.jpg", other(1)]); await page.waitForURL(/paper\/\d/); ok("a photo nobody has read asks who reads it", (await h1()) === "The paper is in. Who reads it?" && calls.length === 0); await shot("paper-who"); await fits("paper who"); await page.getByRole("link", { name: /^I read it myself/ }).click(); await page.waitForURL(/do=self/); await page.locator("input[name=find]").pressSequentially("5104", { delay: 40 }); await page.waitForURL(/find=5104/); await page.locator("a.choice").first().click(); await page.waitForURL(/load=/); await shot("paper-type"); await fits("paper type by hand"); ok("and lets a person type beside the picture", await page.getByLabel("Weight, kg").isVisible());
  await go("/check"); await page.getByRole("link", { name: /^LADO reads it/ }).click(); await page.waitForURL(/reader\?back=/); await press("I agree, switch it on"); await page.waitForURL(/paper\/\d+/); ok("after the yes it goes back to the paper", true); await go("/settings/reader"); await says("On since"); await shot("reader-on");
  for (let i = 0; i < 40 && !calls.length; i++) await page.waitForTimeout(100);
  ok("switched on, it reads what waits, one paper a time, and nothing is kept", calls.length === 1 && calls[0].url === "/v1/responses" && calls[0].key === "Bearer test-key" && calls[0].body.store === false && !JSON.stringify(calls[0].body).includes("5105"));
  await go("/give"); await give(["IMG_0002.jpg", other(2)]); await page.waitForURL(/paper\/\d/); await says("LADO is reading the paper"); await shot("paper-reading"); await page.waitForFunction(() => document.querySelector("h1").textContent === "Is this right?", null, { timeout: 12000 }); ok("the page changes by itself when the paper has been read", await page.getByText("Hard to read").first().isVisible() || (await page.locator("fieldset").count()) > 0); await shot("paper-read"); await fits("paper read");
  await press("This is not its load"); await page.waitForFunction(() => document.querySelector("h1").textContent.startsWith("Which load")); ok("a paper can be taken from its load", true); const thrown = page.url().match(/paper\/\d+/)[0]; await bin(/^Throw away/); await page.waitForURL(/papers$/); await says("is in the bin"); await shot("paper-gone"); ok("and thrown away with one press", true); await undo(); await page.waitForURL(new RegExp(`${thrown}$`)); ok("undo opens it again", true); await bin(/^Throw away/); await page.waitForURL(/papers$/);
  await page.getByRole("link", { name: "Bin", exact: true }).click(); await page.waitForURL(/bin$/); await fits("bin"); await shot("bin"); await press(/^Put back/); await page.waitForURL(/paper\/\d+$/); ok("a paper comes back out of the bin", true); await go("/bin"); await says("Nothing is in the bin");
  await go("/settings/reader"); await press("Switch it off"); await page.getByText("Off", { exact: true }).waitFor(); service.close(); service.closeAllConnections();

  // Several files at once, and a letter
  const letter = `From: a@example.com\r\nSubject: Loads of March\r\nMIME-Version: 1.0\r\nContent-Type: text/html; charset=utf-8\r\n\r\n<p>Hello</p><table><tr><th>Date</th><th>Order no</th><th>From</th><th>To</th><th>Net kg</th></tr><tr><td>01.03.2027</td><td>L-1</td><td>Tartu</td><td>Riga</td><td>21000</td></tr></table>`;
  await go("/give"); await give(["CMR 5105.jpg", other(3)], ["letter.eml", letter, "message/rfc822"], ["a.docx", "text", "text/plain"], ["again.jpg", other(3)]); await says("LADO took 4 files"); await shot("give-many"); await fits("give many");
  const told = (await page.locator("main section[aria-live] li").allInnerTexts()).join(" | "); ok(`each file is told about: ${told.replaceAll("\n", " ").slice(0, 300)}`, /Put to its load/.test(told) && /Loads of March/.test(told) && /cannot read this kind/.test(told) && /here already/.test(told));
  await go("/papers"); await shot("papers"); await fits("papers");
  const lines = () => page.locator("main .rows > li").count(), crossed = () => page.locator("main .is-away").count(), had = await lines(), signs = page.locator("main .rows .trash");
  await toss(/^Throw away/); await bin(/^Throw away/); ok("a paper stays in the list, crossed out, and a second press right after takes no other", (await crossed()) === 1 && (await lines()) === had); await says("1 paper is in the bin"); await page.waitForTimeout(600); await toss(/^Throw away/); await says("2 papers are in the bin"); await shot("papers-away"); await fits("papers away");
  await page.waitForTimeout(600); await page.getByRole("button", { name: "Undo all" }).click(); await page.waitForFunction(() => !document.querySelector(".is-away, .thrown")); await page.waitForTimeout(600); const back = page.waitForResponse((r) => r.request().method() === "POST"); await signs.first().click(); await back; await go("/papers"); ok("undo all brings all back, and whoever leaves the page finds the thrown one gone", (await lines()) === had - 1 && (await crossed()) === 0);
  await go("/bin"); await press(/^Put back/); await page.waitForURL(/paper\/\d+$/); await go("/papers"); ok("it waits in the bin", (await lines()) === had);
  await go("/papers?show=without"); await shot("papers-without"); await fits("papers without");
  ok("a paper of another company cannot be opened", (await ctx.request.get(`${URL}/paper/1/file`)).ok() && await (async () => { const c = await browser.newContext(); try { await enter("other@example.com", "Teine OÜ", c); return (await c.request.get(`${URL}/paper/1/file`)).status() === 404 && (await nothing(await c.request.get(`${URL}/load/1`))); } finally { await c.close(); } })());

  // Programs: a folder with the helper, an assistant
  await go("/settings/folder"); await shot("folder"); await fits("folder"); await go("/settings/programs?may=give"); const key = async (kind, name) => { await page.getByRole("radio").nth(kind).check(); await page.locator("#who").fill(name); await press("Make the key"); const secret = (await page.locator("main section code").first().innerText()).trim(); await shot(`key-${kind}`); await press("I have copied it"); return secret; };
  ok("the kind of key is chosen already", await page.getByRole("radio").nth(1).isChecked()); const giver = await key(1, "Scales"), looker = await key(3, "Looks"), helper = await key(4, "Helps"); await fits("keys five");
  const camt = `<?xml version="1.0"?><Document xmlns="urn:iso:std:iso:20022:tech:xsd:camt.053.001.02"><BkToCstmrStmt><Stmt><Acct><Id><IBAN>EE382200221020145685</IBAN></Id></Acct><Ntry><Amt Ccy="EUR">10.00</Amt><CdtDbtInd>CRDT</CdtDbtInd><Sts>BOOK</Sts><BookgDt><Dt>2027-01-15</Dt></BookgDt></Ntry></Stmt></BkToCstmrStmt></Document>`;
  const byKey = await fetch(`${URL}/api/v1/files`, { method: "POST", headers: { authorization: `Bearer ${giver}`, "x-file-name": "statement.xml" }, body: camt }), answered = await byKey.text(); ok(`a key cannot give a bank statement (${answered.slice(0, 160)})`, byKey.status === 422);
  const dir = path.resolve(".data-check-papers-folder"); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(`${dir}/in`, { recursive: true }); fs.writeFileSync(`${dir}/lado-folder.ps1`, await (await fetch(`${URL}/lado-folder.ps1`)).text());
  fs.writeFileSync(`${dir}/in/Kaalud märts.csv`, "Date;Ticket no;Truck;Gross weight kg;Tare weight kg\n02.03.2027;K-77;412 BKT;38000;15000"); fs.writeFileSync(`${dir}/in/CMR 5106.jpg`, other(4)); fs.writeFileSync(`${dir}/in/readme.docx`, "x"); const old = new Date(Date.now() - 60000); for (const f of fs.readdirSync(`${dir}/in`)) fs.utimesSync(`${dir}/in/${f}`, old, old);
  const run = (shell, keep, secret) => new Promise((done) => execFile(shell, ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", `${dir}/lado-folder.ps1`, "-Folder", `${dir}/in`, "-Lado", URL, "-Keep", `${dir}/${keep}`], { env: { ...process.env, LADO_KEY: secret }, timeout: 40000 }, (e, out, err) => done({ code: e?.code ?? 0, out: `${out}${err}`.trim() })));
  const [old5, bad] = await Promise.all([run("powershell.exe", "five", giver), run("powershell.exe", "bad", "lado_wrong")]);
  ok(`the helper in Windows PowerShell: ${old5.out.replaceAll("\n", " | ")}`, old5.code === 0 && /rts\.csv: waits for a person/.test(old5.out) && /5106\.jpg: put to load/.test(old5.out) && !/docx/.test(old5.out)); ok("a wrong key is told", bad.code === 3 && /does not accept the key/.test(bad.out));
  ok("the key is not readable in its file", !fs.readFileSync(`${dir}/five/key.txt`, "latin1").includes(giver)); const second = await run("powershell.exe", "five", ""); ok(`the second time it sends nothing (${second.out})`, second.code === 0 && second.out === "");
  const seven = await run("pwsh.exe", "seven", giver); ok(`the helper in PowerShell 7: ${seven.out.replaceAll("\n", " | ")}`, seven.code === 0 && /was there already/.test(seven.out));
  const mcp = async (secret, method, params, id = 1) => { const r = await fetch(`${URL}/api/mcp`, { method: "POST", headers: { ...(secret && { authorization: `Bearer ${secret}` }), "content-type": "application/json", accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id, method, params }) }); const text = await r.text(); const line = text.match(/^data: (.*)$/m)?.[1] ?? text; try { return { status: r.status, ...JSON.parse(line) }; } catch { return { status: r.status, text }; } };
  const init = await mcp(looker, "initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "check", version: "1" } }); ok(`an assistant program connects: ${init.result?.serverInfo?.name}`, init.result?.serverInfo?.name === "lado");
  const tools = async (k) => (await mcp(k, "tools/list", {})).result.tools.map((x) => x.name); const [few, many] = [await tools(looker), await tools(helper)]; ok(`it sees ${few.length} tools, or ${many.length} when it may help`, few.length === 5 && many.length === 9 && !few.includes("fill_load"));
  const call = async (k, name, args = {}) => { const r = (await mcp(k, "tools/call", { name, arguments: args })).result; return r?.isError ? r.content[0].text : r ? JSON.parse(r.content[0].text) : "no such tool"; };
  const sum = await call(looker, "totals", { by: "toCountry" }), found = await call(looker, "find_loads", { text: "5103" }); ok(`it adds up ${sum.all?.loads} loads and finds one`, sum.all?.loads >= 30 && found.found === 1 && found.loads[0].kg === 19480);
  const load = found.loads[0].id; ok("it cannot replace a value", /only a person may change/.test(await call(helper, "fill_load", { id: load, values: { kg: 1 } })) && (await call(looker, "find_loads", { text: "5103" })).loads[0].kg === 19480); ok("nor fill in when it may only look", typeof (await call(looker, "fill_load", { id: load, values: { trailer: "1" } })) === "string");
  const added = await call(helper, "add_loads", { loads: [{ date: "2027-03-09", ref: "AS-1", fromPlace: "Tartu", kg: 20000 }] }), filled = await call(helper, "fill_load", { id: added.ids?.[0], values: { toPlace: "Rīga" } }); ok("it adds a load and fills an empty place", added.added === 1 && filled.saved?.[0] === "toPlace"); await go(`/load/${added.ids[0]}`); await page.locator("details.copy > summary").filter({ hasText: "Changes" }).click(); await page.locator("details[open]").getByText("by the assistant program").first().waitFor();
  ok("no key, no door", (await mcp(null, "tools/list", {})).status === 401 && (await mcp(giver, "tools/list", {})).status === 401);

  // Another company
  await go("/settings/start"); await press("Add another company"); await press("Add the company"); await alert("Write the name"); await page.locator("input[name=name]").fill("Kolmas OÜ"); await press("Add the company"); await page.waitForFunction(() => document.querySelector("h1").textContent.startsWith("Kolmas")); ok("a new company starts with its own page", true); await go("/loads"); ok("and an empty table", (await h1()) === "The table is empty"); await go("/papers"); ok("without papers of others", await page.getByText("No papers yet").isVisible());
  fs.rmSync(dir, { recursive: true, force: true });
}, { OPENAI_API_KEY: "test-key", OPENAI_BASE_URL: "http://localhost:3611/v1", LADO_TEST: "1" }),

part("russian-papers", 3597, async ({ URL, ctx, ok, open, page, h1, shot, go, press, more, bin, undo, toss, untoss, nothing, away, says, alert, fits, enter, russian, company }) => {
  await go("/give"); await press("an Excel table"); await page.waitForURL(/give\/\d/); await press("Yes, put"); await page.waitForURL(`${URL}/loads`);
  await go("/settings/companies"); await press("Try a practice list"); await page.waitForURL(/give\/\d/); await press("Yes, save the companies"); await page.waitForURL(/companies/); await says("Complete");
  await go("/give"); await press("a photo of a transport note"); await page.waitForURL(/paper\/\d/); const right = new globalThis.URL(page.url()).pathname;
  await go("/loads?find=5103"); const load = await page.locator("tbody a").first().getAttribute("href");
  await go("/settings/start"); for (const box of await page.getByRole("checkbox").all()) await box.check(); await page.waitForTimeout(700);
  await go("/settings/rules"); await page.locator("input[name=value]").fill("LDPE"); await page.locator("input[name=thenValue]").fill("15 01 02"); await press("Save the rule"); await says("Saved");
  await russian();
  await widths([["start", "/settings/start"], ["rules", "/settings/rules"], ["reader", "/settings/reader"], ["folder", "/settings/folder"], ["papers", "/papers"], ["paper", right], ["paper-new", `${right}?load=new`], ["paper-which", `${right}?load=0`], ["check-paper", "/check"], ["load-paper", load], ["annex", `${load}/annex`], ["cmr", `${load}/cmr`]], { URL, open, shot, fits, ok });
}),

part("work", 3598, async ({ URL, ctx, ok, page, h1, shot, go, press, more, bin, undo, toss, untoss, nothing, away, says, fits }) => {
  // The first page, then an invoice that asks for too much
  await go("/today"); ok(`today: ${await h1()}`, /things need you today/.test(await h1())); await shot("today"); await fits("today");
  await go("/money"); await shot("money"); await fits("money"); await page.locator("main a").filter({ hasText: "2027-124" }).first().click(); await page.waitForURL(/money\/\d/); await shot("bill"); await fits("bill");
  const text = await page.locator("main").innerText(); ok("the invoice says what differs", /Weight: [\d. ]+ t on the invoice/.test(text) || /Price: /.test(text));
  ok("no yes before the yellow questions", await page.getByRole("button", { name: "Yes, it can be paid" }).isDisabled());
  while (await page.getByRole("button", { name: "This is right" }).count()) { const n = await page.getByRole("button", { name: "This is right" }).count(); await press("This is right"); await page.waitForFunction((n) => [...document.querySelectorAll("button")].filter((b) => b.textContent.trim() === "This is right").length < n, n); }
  await press("Yes, it can be paid"); await says("This invoice has a yes"); ok("a yes is given", true);
  // Payment file: LADO makes it, nothing is paid
  await go("/money/bank"); await shot("bank"); await fits("bank"); const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: /^Make a file/ }).click()]);
  const xml = fs.readFileSync(await file.path(), "utf8"); ok(`the payment file: ${file.suggestedFilename()}`, xml.includes("pain.001.001.09") && /<CtrlSum>\d+\.\d\d<\/CtrlSum>/.test(xml)); await says("The file is saved on this computer"); await go("/money/bank"); await says("Already in a file"); ok("what is in a file is not offered again", true);
  // Writing an invoice for loads, its e-invoice
  await go("/money/out"); await fits("sales"); await page.locator("details.copy summary").first().click(); await press("Write the invoice"); await page.waitForURL(/money\/\d/); ok(`an invoice is written: ${await h1()}`, /2026\d{4}/.test(await page.locator("main").innerText())); await shot("sale"); await fits("sale");
  const e = await ctx.request.get(`${page.url()}/file.xml`); ok("its e-invoice", e.ok() && (await e.text()).includes("urn:cen.eu:en16931:2017"));
  // Books
  await go("/money/books"); await shot("books"); await fits("books"); const [books] = [await ctx.request.get(`${URL}/money/books/file.xlsx?month=2026-12`)]; ok("the Excel file for the bookkeeper", books.ok() && (await books.body()).subarray(0, 2).toString() === "PK"); const csv = async () => (await (await ctx.request.get(`${URL}/money/books/file.csv?month=2026-12`)).text()).split("\r\n"); ok("the same entries as plain text for any program", (await csv()).some((l) => /;2026-12-\d\d;.*;1200;/.test(l))); await page.locator("summary").filter({ hasText: "Account numbers in your program" }).click(); await page.locator("#th-1200").fill("62.01"); await away(); await says("Saved"); await fits("books with their numbers"); ok("the files carry the account numbers of that program", (await csv()).some((l) => /;62\.01;/.test(l)) && !(await csv()).some((l) => /;1200;/.test(l))); await page.locator("#th-1510").fill("<b>"); await away(); await page.waitForFunction(() => document.querySelector("#th-1510").getAttribute("aria-invalid") === "true"); ok("and refuses what is no account number", true); await page.locator("#th-1510").fill(""); await away();
  await go("/money/own"); await fits("own"); await says("Your next invoice gets the number"); await page.getByLabel("The last invoice number in your old program").fill("ABC"); await page.locator("#m-no").blur(); await says("does not understand this value"); await page.locator("#m-no").fill("AB-2026-0412"); await page.locator("#m-no").blur(); await page.waitForFunction(() => /AB-\d{4}-\d{4}/.test(document.querySelector("main").innerText)); ok("invoice numbers go on from the old program", true); await shot("own-number"); await page.locator("#m-no").fill(""); await page.locator("#m-no").blur(); await page.waitForFunction(() => !/AB-/.test(document.querySelector("main").innerText)); await go("/money/new"); await fits("new invoice");
}, {}, ""),

part("trucks", 3599, async ({ URL, ctx, ok, open, page, h1, shot, go, press, more, bin, undo, toss, untoss, nothing, away, says, fits }) => {
  // A deal: a loss is shown, a yes opens planning
  await go("/deals"); await fits("deals"); await page.locator("main a").filter({ hasText: "2704" }).first().click(); await page.waitForURL(/deals\/\d/); await fits("deal"); ok("no planning before a yes", !(await page.getByText("Plan loads", { exact: true }).count()));
  await press("Say yes to the deal"); await page.getByText("Plan loads", { exact: true }).waitFor(); await press("Plan 1 load"); await page.getByText("planned", { exact: true }).first().waitFor(); ok("a load is planned from the deal", true); await shot("deal");
  await go("/deals/new"); await fits("new deal"); await press("Make the deal"); await page.waitForTimeout(500); ok("an empty deal is refused", page.url().endsWith("/deals/new"));
  const f = { Number: "2801", Material: "Cardboard", "Bought from": "Näidis Paber OÜ", "Sold to": "Näidis Tehas OÜ", "Buying price, € per tonne": "100", "Selling price, € per tonne": "90", "Tonnes together": "50" }; for (const [l, v] of Object.entries(f)) await page.getByLabel(l, { exact: true }).fill(v);
  await says("This deal loses money"); await press("Make the deal"); await page.waitForURL(/deals\/\d/); ok("a deal by hand", (await h1()).includes("Cardboard"));
  // A deal that waits saves itself. One with a yes asks before a price takes the yes away
  const deal = new globalThis.URL(page.url()).pathname, price = page.getByLabel("Selling price, € per tonne"); await price.fill("140"); await away(); await says("Saved"); await go(deal); ok("a change in a deal is saved by itself", /^140/.test(await price.inputValue()));
  await price.fill("abc"); await page.getByLabel("Material", { exact: true }).fill("Cardboard A"); await away(); await says("Look at the red field"); await go(deal); ok("a wrong price stays out, the rest is kept", /^140/.test(await price.inputValue()) && (await page.getByLabel("Material", { exact: true }).inputValue()) === "Cardboard A");
  await press("Say yes to the deal"); await page.getByText("Plan loads", { exact: true }).waitFor(); await price.fill("150"); await away(); await says("Save and ask for a new yes"); await page.waitForTimeout(600); await shot("deal-asks"); await fits("deal asks"); await press("Undo"); ok("undo keeps the yes and the price", /^140/.test(await price.inputValue())); await price.fill("150"); await press("Save and ask for a new yes"); await page.getByRole("button", { name: "Say yes to the deal" }).waitFor(); ok("a new price needs a new yes", true);
  // Something new waits in the browser until it is made
  await go("/deals/new"); await page.getByLabel("Number", { exact: true }).fill("2899"); await page.waitForTimeout(700); await go("/deals"); await go("/deals/new"); await says("What you typed last time is back"); ok("a new deal is not lost with the page", (await page.getByLabel("Number", { exact: true }).inputValue()) === "2899"); await shot("deal-draft"); await fits("deal draft"); await press("Begin with an empty one"); ok("or begins empty", (await page.getByLabel("Number", { exact: true }).inputValue()) === ""); await page.waitForTimeout(600); await go("/deals/new"); await page.waitForTimeout(300); ok("and stays empty", (await page.getByText("What you typed last time is back").count()) === 0);
  // The list behind the three dots, by keyboard
  await go(deal); const dots = page.getByRole("button", { name: "More", exact: true }).first(); await dots.focus(); await page.keyboard.press("Enter"); await page.getByRole("menuitem").first().waitFor(); await shot("menu"); await page.waitForFunction(() => document.activeElement.getAttribute("role") === "menuitem"); ok("the first line has the focus", true); await page.keyboard.press("End"); await page.keyboard.press("Escape"); ok("Esc closes it and goes back to the dots", (await page.getByRole("menuitem").count()) === 0 && await dots.evaluate((e) => e === document.activeElement));
  // The board: truck, weight, driver, paper
  await go("/trucks"); await shot("trucks"); await fits("trucks"); const lane = (n) => page.locator(".lanes > *").nth(n), many = async (n) => lane(n).locator(".truck").count(), was = await many(0);
  await lane(0).locator("summary").first().click(); await lane(0).getByLabel("Truck", { exact: true }).first().fill("999 TST"); await lane(0).getByRole("button", { name: "Save" }).first().click(); await page.waitForFunction((n) => document.querySelectorAll(".lanes > *")[0].querySelectorAll(".truck").length === n, was - 1); ok("a load with a truck moves on", true);
  const mine = lane(1).locator(".truck").filter({ hasText: "999 TST" }); await mine.getByLabel("Weight at loading, kg").fill("21 300"); await mine.getByRole("button", { name: "It is loaded" }).click(); await lane(2).locator(".truck").filter({ hasText: "999 TST" }).waitFor(); ok("a load with a weight is on the road", true);
  await more(/Link for the driver/, lane(2).locator(".truck").filter({ hasText: "999 TST" })); await lane(2).getByText("Copied").first().waitFor(); const link = await page.evaluate(() => navigator.clipboard.readText()); ok("the driver's link", link.startsWith(`${URL}/d/`)); await fits("trucks with a link"); await shot("trucks-link");
  // The driver has no account
  const guest = await browser.newContext({ viewport: { width: 390, height: 800 } }); try { const d = await guest.newPage(); d.setDefaultTimeout(8000); await d.goto(`${link}?l=en`); await d.waitForTimeout(600); await shot("driver", d); await fits("driver", d); const words = await d.locator("body").innerText(); ok("the driver sees the load, no prices", words.includes("999 TST") && !/€/.test(words));
    await d.setInputFiles("input[type=file]", { name: "cmr.jpg", mimeType: "image/jpeg", buffer: fs.readFileSync("samples/practice-note.jpg") }); await d.waitForTimeout(1500); await shot("driver-done", d); await more("Stop this link", page.locator(".truck").filter({ has: page.locator("input[readonly]") })); await page.locator(".truck input[readonly]").waitFor({ state: "detached" }); await d.goto(`${link}?l=en`); ok("a link that was stopped opens nothing", (await d.locator("body").innerText()).includes("does not work any more"));
    ok("a changed link opens nothing", !(await (await guest.request.get(link.replace(/.$/, (c) => (c === "A" ? "B" : "A")))).text()).includes("999 TST")); ok("the link opens nothing else", new globalThis.URL((await guest.request.get(`${URL}/loads`)).url()).pathname === "/sign-in"); } finally { await guest.close(); }
  await go("/trucks"); ok("the photo took the load off the board", (await page.locator(".truck").filter({ hasText: "999 TST" }).count()) === 0); await go("/loads?find=999"); ok("and it stays in the table", (await page.locator("tbody tr").count()) === 1);
  // The yard
  await go("/stock"); await shot("stock"); await fits("stock"); await page.locator(".piles summary").first().click(); await page.locator(".piles input").first().fill("50"); await page.locator(".piles button").first().click(); await says(/Written down/); ok("the yard is counted", true);
}, {}, ""),

part("weights", 3603, async (tools) => {
  const { page, ok, go, press, more, bin, undo, toss, untoss, nothing, away, says, shot, fits, russian } = tools, rows = () => page.locator("#off .rows > li").count(), usual = page.locator("#weights form").first(), one = page.locator("#weights form").nth(1);
  // A load whose receiver weighed 420 kg less
  await go("/today"); await page.locator(".job").filter({ hasText: "weighed differently" }).getByRole("link").click(); await page.waitForURL(/trucks/); await page.waitForFunction(() => document.querySelector("#off button")); ok("the first page leads to the list", (await rows()) === 1); await shot("weights-list"); await fits("weights list");
  const mail = decodeURIComponent(await page.locator("#off").getByRole("link", { name: /^Write to the receiver/ }).getAttribute("href")); ok("the letter has the receiver, both weights and the difference", mail.startsWith("mailto:saskaitos@example.com?") && /we loaded .* kg, you weighed .* kg/.test(mail) && /difference is 420 kg/.test(mail));
  const load = await page.locator("#off a[href^='/load/']").first().getAttribute("href"); await go(load); ok("the load says it too", /−420 kg/.test(await page.locator("#there").innerText())); await shot("weights-load"); await fits("weights load");
  // The limits
  await go("/settings/rules"); await shot("weights-rules"); await fits("weights rules"); await usual.getByLabel("Percent of the load").fill("0,5"); await usual.getByText("that is 110 kg").waitFor(); ok("it says what the two mean", true); await usual.getByLabel("Percent of the load").fill("50"); await away(); await usual.getByText(/percent up to 10/).waitFor(); ok("50 percent is refused", (await usual.getByLabel("Percent of the load").getAttribute("aria-invalid")) === "true");
  await usual.getByLabel("Percent of the load").fill("0,5"); await away(); await usual.getByText("Saved.", { exact: true }).waitFor(); await go("/trucks"); ok("half a percent is not enough for 420 kg", (await rows()) === 1); await go("/settings/rules"); ok("the limit is kept", (await usual.getByLabel("Percent of the load").inputValue()) === "0.5");
  await one.getByLabel("Company").fill("Pavyzdys Plastikas UAB"); await one.getByRole("button", { name: "Add" }).click(); await one.getByText(/percent up to 10/).waitFor(); ok("a company with nothing typed is refused", true); await one.getByLabel("Percent of the load").fill("3"); await one.getByRole("button", { name: "Add" }).click(); await page.locator("#weights .rows b").filter({ hasText: "Pavyzdys" }).waitFor(); await shot("weights-own"); await fits("weights own");
  await go("/trucks"); ok("what was agreed with one company counts", (await rows()) === 0); await go("/settings/rules"); await toss(/^Throw away/, page.locator("#weights")); await go("/trucks"); ok("and stops counting", (await rows()) === 1);
  await go(load); const at = `/load/${load.split("/").at(-1)}`; await russian(); await widths([["weights-list", "/trucks"], ["weights-load", at], ["weights-rules", "/settings/rules"]], tools);
  await go("/trucks"); await press(OWN.leave); await page.waitForFunction(() => !document.querySelector("#off")); ok("left so, it is quiet", true); await go("/today"); ok("also on the first page", !(await page.locator(".job").filter({ hasText: OWN.there }).count())); await go(load); ok("and the load remembers who weighed what", OWN.at.test(await page.locator("main").innerText())); await go("/money/books"); ok("the change of the limit is written down", OWN.limit.test(await page.locator("main").textContent()));
}, {}, ""),

part("doors", 3600, async ({ URL, ctx, ok, open, awake, page, h1, shot, go, press, more, bin, undo, toss, untoss, nothing, away, says, alert, fits, enter }) => {
  // The site, for somebody nobody knows
  for (const [name, width] of [["site", 1280], ["site-phone", 390]]) { const p = await open(width); for (const at of ["/", "/pricing", "/sign-in"]) { await p.goto(URL + at); await shot(`${name}${at.replace("/", "-")}`, p); await fits(`${name} ${at}`, p); } await p.close(); }
  for (const [own, l] of [["Русский", "ru"], ["Eesti", "et"], ["English", "en"]]) {
    const p = await open(360); await p.goto(URL + "/"); await awake(p); await p.locator(".tongue summary").click(); await p.locator(".tongue").getByRole("button", { name: own }).click(); await p.waitForFunction((l) => document.documentElement.lang === l && !document.querySelector(".tongue").open, l); ok(`the flag changes the page to ${l}`, true);
    for (const width of [390, 360, 320]) { await p.setViewportSize({ width, height: 700 }); await p.waitForTimeout(60); const free = await p.evaluate(() => Math.round(innerWidth - document.querySelector(".site-top .btn").getBoundingClientRect().right)); ok(`the top of the page fits ${width} in ${l}: ${free}`, free >= 8 && (await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))); }
    await p.locator(".tongue summary").click(); await shot(`tongue-${l}`, p); await p.keyboard.press("Escape"); ok("Escape shuts the list", !(await p.locator(".tongue").evaluate((e) => e.open))); await p.close();
  }
  await go("/"); await page.getByLabel("To", { exact: true }).selectOption("PL"); ok("the example follows the countries", (await page.locator(".demo-copies").innerText()).includes("KOTKAS") && !(await page.locator(".demo-copies").innerText()).includes("APUS")); await page.locator("#x-day").fill("2027-09-02"); ok("and the day", (await page.locator(".demo-copies").innerText()).includes("DIWASS"));
  await go("/pricing"); const sum = () => page.locator(".total b").innerText(), one = await sum(); await page.getByText("Books", { exact: true }).click(); ok(`books bring invoices: ${one}, ${await sum()}`, (await sum()) !== one && (await page.getByRole("checkbox", { name: /^Invoices and bank/ }).isChecked()));
  for (const at of ["/today", "/loads", "/money", "/money/books", "/load/1", "/settings/people", "/table.xlsx", "/paper/1/file", "/money/1/file.xml"]) { const r = await ctx.request.get(URL + at); ok(`${at} is closed`, new globalThis.URL(r.url()).pathname === "/sign-in" || r.status() >= 400); }
  await go("/sign-in"); await page.getByRole("textbox").first().fill("person@example.com"); await page.locator("form button").first().click(); await page.locator("input[name=code]").fill("000000"); await alert(/code/i); ok("a wrong code does not open", page.url().endsWith("/sign-in"));
  // The owner lets others in; each sees only what the role allows
  await enter("person@example.com", ""); await go("/settings/people"); await shot("people"); await fits("people");
  const let_in = async (email, role) => { await go("/settings/people"); await page.getByLabel("E-mail").first().fill(email); const box = page.getByRole("radio", { name: new RegExp(`^${role}`) }); if (await box.count()) await box.first().check(); else await page.getByLabel(/What may this person do/).selectOption({ label: role }); await press("Let in"); await says(/may come in/); };
  await let_in("looks@example.com", "Only looks"); await let_in("books@example.com", "Bookkeeper");
  const as = async (email, open, shut, finds) => { const c = await browser.newContext(); try { const p = await enter(email, null, c); await p.goto(`${URL}/today`); ok(`${email} is let in without making a company`, p.url().endsWith("/today")); for (const at of open) { await p.goto(URL + at); ok(`${email} may open ${at}`, new globalThis.URL(p.url()).pathname === at); } await p.goto(`${URL}/settings/people`); ok(`${email} cannot let others in`, !(await p.getByRole("button", { name: "Let in" }).count())); for (const at of shut) { await p.goto(URL + at); await p.waitForURL(/no-right/).catch(() => {}); ok(`${email} may not open ${at}`, new globalThis.URL(p.url()).pathname !== at); } if (finds) { const got = (await (await c.request.get(`${URL}/api/find?q=N%C3%A4idis`)).json()).groups.map((g) => g.key); ok(`${email} finds only what this person may see: ${got}`, got.join() === finds.join()); } } finally { await c.close(); } };
  await as("looks@example.com", ["/loads", "/stock"], ["/money", "/money/bank", "/money/books", "/deals"], ["loads", "firms"]); await as("books@example.com", ["/loads", "/money", "/money/bank", "/money/books"], []);
  const all = (await (await ctx.request.get(`${URL}/api/find?q=N%C3%A4idis`)).json()).groups.map((g) => g.key); ok(`the owner finds everything: ${all}`, ["loads", "papers", "firms", "money", "deals"].every((k) => all.includes(k)));
  await page.locator("details.account summary").click(); await press("Sign out"); await page.waitForURL(`${URL}/`); ok("signed out", new globalThis.URL((await ctx.request.get(`${URL}/today`)).url()).pathname === "/sign-in");
}, {}, null),

part("way", 3604, async ({ URL, ok, open, awake, page, go, fits, shot, russian }) => {
  const at = (p = page) => { const u = new globalThis.URL(p.url()); return u.pathname + u.search; }, back = (p = page) => p.locator(".trail-back").click(), count = async (p = page) => (await p.locator(".hops span").count()) ? p.locator(".hops span").innerText() : "";
  const to = async (path, p = page) => { await p.waitForURL((u) => u.pathname + u.search === path); await awake(p); }, crumbs = async (p = page) => (await p.locator(".trail li").allInnerTexts()).map((x) => x.trim()).join(" > ");
  // From a list on to the next one and back to the same place of the same list.
  await go("/loads?show=waits"); const ids = await page.locator("main tbody a").evaluateAll((l) => l.map((a) => a.getAttribute("href")));
  const link = page.locator("main tbody a").nth(9); await link.scrollIntoViewIfNeeded(); await page.evaluate(() => scrollTo(0, 420)); await page.waitForTimeout(200); const y = await page.evaluate(() => scrollY);
  await link.click(); await to(ids[9]); const all = ids.length; ok("a load knows its place in the list", (await count()) === `10 of ${all}`);
  ok("the path names the list and the load", (await crumbs()) === `Loads > ${await page.locator("h1").innerText()}`); await shot("way-load");
  await page.getByRole("link", { name: "Next" }).click(); await to(ids[10]); await page.getByRole("link", { name: "Next" }).click(); await to(ids[11]); ok("two further", (await count()) === `12 of ${all}`);
  await page.getByRole("link", { name: "Previous" }).click(); await to(ids[10]);
  await back(); await to("/loads?show=waits"); await page.waitForTimeout(400); const y2 = await page.evaluate(() => scrollY); ok(`back stands in the same place of the same list (${y}, ${y2})`, y > 200 && Math.abs(y - y2) < 3);
  await page.locator("main tbody a").first().click(); await to(ids[0]); ok("before the first there is nothing", (await page.getByRole("link", { name: "Previous" }).count()) === 0 && (await count()) === `1 of ${all}`);
  await page.goBack(); await to("/loads?show=waits"); await page.locator("main tbody a").last().click(); await to(ids.at(-1)); ok("after the last there is nothing", (await page.getByRole("link", { name: "Next" }).count()) === 0);
  // A list longer than the page counts everything it holds.
  await go("/loads"); await page.locator("main tbody").evaluate((e) => { e.dataset.list = `900,${[...e.querySelectorAll("a")].map((a) => a.pathname.split("/").pop()).join(",")},901,902`; }); const n = await page.locator("main tbody a").count(); await page.locator("main tbody a").nth(1).click(); await page.waitForURL(/load\/\d/); await awake(page); ok("a long list is counted whole", (await count()) === `3 of ${n + 3}`);
  // Opened by its address there is no list, and back leads to where such pages are.
  const fresh = await open(); await fresh.goto(URL + ids[3]); await awake(fresh); ok("no list, no next one", (await count(fresh)) === ""); await back(fresh); await to("/loads", fresh); await fresh.close();
  // Back goes to where somebody was, and past what was only on the way.
  await go("/send"); await page.locator("details.reg summary").nth(1).click(); const row = page.locator("details.reg[open] ul a").first(); const reg = await row.getAttribute("href"), waits = (await page.locator("details.reg[open] .tag-wait").first().innerText()).match(/\d+/)[0]; await row.click(); await to(reg); ok(`a register counts all its loads (${waits}, ${await count()})`, (await count()) === `1 of ${waits}`); await back(); await to("/send"); ok("back to the registers", true);
  await go("/loads"); await page.locator("main tbody a").first().click(); await page.waitForURL(/load\/\d/); await awake(page); const asks = at(); await page.getByRole("link", { name: /^Answer/ }).click(); await page.waitForURL(/check/); await awake(page); ok("questions of a load say whose they are", /^Loads > .+ > Questions$/.test(await crumbs())); await fits("questions"); await page.locator("main").getByRole("link", { name: "Skip" }).first().click(); await page.waitForURL(/n=1/); await awake(page); await back(); await to(asks); ok("back past the skipped question", true); await back(); await to("/loads"); ok("and on to the list", true);
  // The path itself.
  await go("/papers"); await page.locator("main .rows a").nth(4).click(); await page.waitForURL(/paper\/\d/); await awake(page); ok("a paper stands two pages deep", /^Loads > Papers > .+/.test(await crumbs()) && (await count()).startsWith("5 of")); await shot("way-paper"); const dots = await page.locator(".steps").evaluate((e) => ({ own: e.getBoundingClientRect().right, last: e.lastElementChild.getBoundingClientRect().right, main: document.querySelector(".trail").getBoundingClientRect().right })); ok(`the steps are as wide as the page (${JSON.stringify(dots)})`, Math.abs(dots.last - dots.main) < 2);
  await page.locator(".trail").getByRole("link", { name: "Papers" }).click(); await to("/papers"); ok("a word of the path opens its page", true);
  await go("/money"); await page.locator("main .rows a").first().click(); await page.waitForURL(/money\/\d/); await awake(page); ok("an invoice: a path and no tabs", /^Money > To pay > .+/.test(await crumbs()) && (await page.locator(".tabs").count()) === 0); await shot("way-invoice");
  await go("/deals"); await page.locator("main .rows a").first().click(); await page.waitForURL(/deals\/\d/); await awake(page); ok("a deal", /^Deals > .+/.test(await crumbs()) && / of /.test(await count())); await shot("way-deal");
  await go("/settings"); await page.getByRole("link", { name: /KOTKAS/ }).first().click(); await page.waitForURL(/settings\/out/); await awake(page); ok("a register", (await crumbs()) === "Settings > Data in and out > KOTKAS"); await shot("way-register"); await back(); await to("/settings");
  // As wide as the table of loads, and nothing sticks out on a phone.
  const inner = [ids[2], "/load/new", "/check", "/deals/new", "/money/new", "/money/out/new", "/give/paste", "/give/google", "/settings/programs/help", "/settings/reader", "/settings/folder", "/settings/out/kotkas"];
  const pages = [...inner, "/today", "/loads", "/trucks", "/papers", "/deals", "/money", "/money/out", "/money/own", "/money/bank", "/money/books", "/stock", "/send", "/give", "/settings", "/settings/start", "/settings/parts", "/settings/companies", "/settings/rules", "/settings/programs", "/settings/people"];
  await Promise.all([1280, 1280, 1280, 390, 320].map(async (width, i) => {
    const p = await open(width);
    for (const path of width === 1280 ? pages.filter((_, k) => k % 3 === i) : inner) {
      await p.goto(URL + path); await p.waitForFunction(() => !document.querySelector(".greys") && document.querySelector("h1")); if (width !== 1280) { await fits(`${width} ${path}`, p); if (width === 390 && path === "/load/new") await shot("way-phone-new", p); continue; }
      const gap = await p.evaluate(() => { const m = document.querySelector("main"), end = m.getBoundingClientRect().right - parseFloat(getComputedStyle(m).paddingRight); return end - Math.max(...[...m.querySelectorAll("*")].filter((e) => { const k = getComputedStyle(e); return !e.closest(".trail, .tabs") && e.offsetWidth && (parseFloat(k.borderRightWidth) || k.backgroundColor !== "rgba(0, 0, 0, 0)"); }).map((e) => e.getBoundingClientRect().right)); });
      ok(`${path} is as wide as the others (${Math.round(gap)})`, gap < 2); await fits(path, p);
    }
  }));
  const phone = await open(390); await phone.goto(`${URL}/loads`); await awake(phone); await phone.locator("main tbody a").nth(2).click(); await phone.waitForURL(/load\/\d/); await awake(phone); await fits("a load on a phone", phone); await shot("way-phone", phone); ok("one step back on a phone", (await phone.locator(".trail li:visible").allInnerTexts()).join() === "Loads"); await phone.getByRole("link", { name: "Next" }).click(); await phone.waitForFunction(() => /^4 of/.test(document.querySelector(".hops span")?.textContent ?? "")); ok("the next one on a phone", true);
  await russian(); for (const width of [1024, 760, 390, 320]) { const p = await open(width); await p.goto(`${URL}/papers`); await awake(p); await p.locator("main .rows a").nth(1).click(); await p.waitForURL(/paper\/\d/); await awake(p); await p.locator(".hops").waitFor(); await fits(`${IN} ${width} a paper with its path`, p); await shot(`way-${IN}-${width}`, p); }
}, {}, ""),
part("russian-work", 3601, async (tools) => {
  const { page, go, russian } = tools, link = async (at, word) => { await go(at); const href = await page.locator("main a").filter({ hasText: word }).first().getAttribute("href"); return href; };
  const bill = await link("/money", "2027-124"), deal = await link("/deals", "2702"); await russian();
  await widths([["today", "/today"], ["trucks", "/trucks"], ["deals", "/deals"], ["deal", deal], ["deal-new", "/deals/new"], ["stock", "/stock"], ["money", "/money"], ["bill", bill], ["money-new", "/money/new"]], tools);
}, {}, ""),
part("russian-money", 3602, async (tools) => {
  const { page, go, russian } = tools; await go("/money/out"); const sale = await page.locator("main a").filter({ hasText: /2026\d{4}/ }).first().getAttribute("href"); await russian();
  await widths([["sales", "/money/out"], ["sale", sale], ["sale-new", "/money/out/new"], ["bank", "/money/bank"], ["books", "/money/books"], ["own", "/money/own"], ["people", "/settings/people"], ["parts", "/settings/parts"], ["more", "/more"], ["site", "/"], ["pricing", "/pricing"]], tools);
}, {}, ""),
]);
await browser.close();
console.log(wrong.length ? `\n${wrong.length} wrong:\n- ${wrong.join("\n- ")}` : "\nall fine");
process.exit(wrong.length ? 1 : 0);
