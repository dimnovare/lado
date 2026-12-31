// Takes pictures of pages with a practice person signed in, to look at them. Needs a server: node test/look.mjs <address> <width> <path> ...
import fs from "node:fs";
import { chromium } from "playwright-core";

const [URL, width, ...paths] = process.argv.slice(2), KEEP = "shots/person.json", WHO = process.env.WHO ?? "practice@example.com";
const browser = await chromium.launch({ channel: "chrome" });
const ctx = await browser.newContext({ viewport: { width: Number(width), height: 900 }, ...(fs.existsSync(KEEP) && { storageState: KEEP }) });
if (process.env.SAYS) await ctx.addCookies([{ name: "lang", value: process.env.SAYS, url: URL }]);
const page = await ctx.newPage(), wrong = []; page.setDefaultTimeout(15000);
page.on("pageerror", (e) => wrong.push(`page error ${page.url()}: ${e.message}`));
page.on("console", (m) => { if (m.type() === "error") wrong.push(`console ${page.url()}: ${m.text().slice(0, 160)}`); });
if (!paths.includes("/sign-in")) {
  await page.goto(`${URL}/today`, { waitUntil: "networkidle" });
  if (page.url().endsWith("/sign-in")) {
    await page.getByRole("textbox").first().fill(WHO);
    await page.locator("form button").first().click();
    const code = await page.locator("[data-code]").innerText();
    await page.locator("input[name=code]").fill(code);
    await page.waitForURL(/today|welcome/);
  }
  if (page.url().endsWith("/welcome")) { await page.getByRole("button", { name: /practice/i }).click(); await page.waitForURL(/today/); }
  await ctx.storageState({ path: KEEP });
}
for (const p of paths) {
  // "/money>NP-0311" opens the page and then the link with those words.
  const [at, word] = p.split(">");
  await page.goto(URL + at, { waitUntil: "networkidle" });
  if (word) { await page.locator("main a").filter({ hasText: word }).first().click(); await page.waitForURL((u) => u.pathname !== at.split("?")[0]); await page.waitForLoadState("networkidle"); }
  const name = `shots/look${p.replace(/[^\w]+/g, "-")}-${width}${process.env.SAYS ?? ""}.png`;
  await page.screenshot({ path: name, fullPage: true });
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  console.log(name, page.url().slice(URL.length), wide > 0 ? `TOO WIDE by ${wide}` : "");
}
for (const w of [...new Set(wrong)].slice(0, 6)) console.log("WRONG", w);
await browser.close();
