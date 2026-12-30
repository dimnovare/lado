import fs from "node:fs";
import { expect, it, vi } from "vitest";
import { readTable } from "@/core/read";
import { board, stock } from "@/db/deals";
import { listRows, moneyBook, toInvoice } from "@/db/money";
import { open } from "@/db/open";
import { fillPractice } from "@/db/practice";
import { things } from "@/db/today";
import { PARTS } from "@/core/people";
import { listLoads } from "@/db/work";

vi.mock("server-only", () => ({}));

it("the practice company has something on every page, and nothing of it is broken", async () => {
  const db = await open("memory"), t = await readTable("a.xlsx", new Uint8Array(fs.readFileSync("samples/practice-table.xlsx"))); if (typeof t === "string") throw new Error(t);
  await fillPractice(db, 1, "Practice company", t, "ann@example.com");
  const all = await listLoads(db, 1), today = new Date().toISOString().slice(0, 10), dates = all.map((l) => l.date).filter((d): d is string => !!d).sort();
  expect(dates.at(-1)! <= today).toBe(true); expect(dates.at(-1)! >= new Date(Date.now() - 9 * 86_400_000).toISOString().slice(0, 10)).toBe(true);
  const b = await moneyBook(db, 1), at = (n: string) => b.invoices.find((i) => i.number === n)!;
  expect(at("NP-0311")).toMatchObject({ step: "yes", findings: [] }); expect(at("NP-0311").paid).toBe(at("NP-0311").total); expect(at("NP-0327").open).toEqual([]); expect(at("2027-124").open.map((f) => f.key)).toEqual(["weight"]); expect(at("PT-0417").open.map((f) => [f.key, f.more])).toEqual([["haul", 8000]]);
  expect(b.invoices.filter((i) => i.way === "out")).toHaveLength(3); expect(b.invoices.some((i) => i.late && i.way === "out")).toBe(true); expect(toInvoice(b, null).length).toBeGreaterThan(1);
  expect((await listRows(db, 1, b)).filter((r) => r.left > 0).length).toBeGreaterThan(0);
  const places = new Set((await board(db, 1)).map((o) => o.place)); expect([...places].sort()).toEqual(["found", "needs", "paper", "road"]);
  expect((await stock(db, 1, "Practice company"))[0].piles.find((p) => p.code === "150102")?.trucks).toBe(0);
  const got = await things(db, { id: 1, name: "Practice company" }, all, 0, { parts: [...PARTS], loads: true, approve: true, money: true }); expect(got.list.length).toBeGreaterThan(6); expect(got.list.find((o) => o.key === "weights")).toMatchObject({ n: 1, less: 420 });
}, 60_000);
