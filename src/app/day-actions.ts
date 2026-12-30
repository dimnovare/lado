"use server";

import { redirect } from "next/navigation";
import { cleanKg } from "@/core/clean";
import { driverToken } from "@/core/driver";
import { arrive, countYard, DEAL_KEYS, dropPlanned, getDeal, linkNoOf, planLoads, removeYard, saveDeal, saveYard, setLimit, sortWaste, stepDeal, takeLinkBack, type DealKey } from "@/db/deals";
import type { Deal } from "@/db/money";
import { address, secret } from "@/db/sign-in";
import { leaveOff } from "@/db/slack";
import { runRules, saveLoad } from "@/db/work";
import { done, here, number } from "./ask";

const words = (v: unknown, most = 300) => (typeof v === "string" ? v.slice(0, most) : "");
const day = () => new Date().toISOString().slice(0, 10);

/* ---------- deals ---------- */

/** id 0 makes a new deal and opens it. Returns the fields that could not be understood. */
export async function keepDeal(id: number, typed: Partial<Record<DealKey, string>>): Promise<DealKey[]> {
  const { db, company, who } = await here(), said = Object.fromEntries(DEAL_KEYS.flatMap((k) => (typeof typed?.[k] === "string" ? [[k, words(typed[k])]] : [])));
  const r = await saveDeal(db, company, number(id) || null, said, who);
  if ("bad" in r) return r.bad;
  done();
  if (!number(id)) redirect(`/deals/${r.id}`);
  return [];
}
/** Yes and no belong to somebody with the right to agree; finished and open again are office work. */
export async function sayDeal(id: number, step: Deal["step"]): Promise<void> {
  const { db, company, who } = await here(step === "done" ? "loads" : "approve");
  if (step === "wait" && (await getDeal(db, company, number(id)))?.step === "yes") return;
  await stepDeal(db, company, number(id), step, who); done();
}
export async function planDeal(id: number, dates: string[]): Promise<number> {
  const { db, company } = await here();
  const n = await planLoads(db, company, number(id), Array.isArray(dates) ? dates.map((d) => words(d, 10)) : []);
  done();
  return n;
}

/* ---------- trucks ---------- */

/** Truck and carrier of a load. false: not understood. */
export async function sayTruck(id: number, typed: { truck: string; carrier: string }): Promise<boolean> {
  const { db, company, who } = await here();
  if (!words(typed?.truck).trim()) return false;
  const bad = await saveLoad(db, company, number(id), { truck: words(typed.truck, 40), carrier: words(typed.carrier, 200) }, "person", who);
  if (bad?.length === 0) done();
  return bad?.length === 0;
}
/** The weight at loading makes a planned load a real one. */
export async function sayLoaded(id: number, kg: string): Promise<boolean> {
  const { db, company, who } = await here(), w = cleanKg(words(kg, 20));
  if (w === null || w <= 0 || w > 100_000) return false;
  const bad = await saveLoad(db, company, number(id), { kg: String(w), date: day() }, "person", who);
  if (bad?.length !== 0) return false;
  await runRules(db, company, [number(id)]); done();
  return true;
}
export async function sayArrived(id: number): Promise<void> { const { db, company, who } = await here(); await arrive(db, company, number(id), day(), null, "person", who); done(); }
export async function notGoing(id: number): Promise<void> { const { db, company } = await here(); await dropPlanned(db, company, number(id)); done(); }
export async function driverLink(id: number): Promise<string> { const { db, company } = await here(); return `${address()}/d/${driverToken(secret(), company, number(id), (await linkNoOf(db, company, number(id))) ?? 0)}`; }
/** The receiver weighed something else, and the office knows about it. */
export async function leaveWeight(id: number): Promise<void> { const { db, company, who } = await here(); await leaveOff(db, company, number(id), who); done(); }
export async function stopLink(id: number): Promise<void> { const { db, company } = await here(); await takeLinkBack(db, company, number(id)); done(); }

/* ---------- the yard ---------- */

export async function keepYard(id: number, y: { name: string; place: string }): Promise<boolean> { const { db, company } = await here(), r = await saveYard(db, company, number(id) || null, { name: words(y?.name), place: words(y?.place) }); done(); return r !== null; }
export async function dropYard(id: number): Promise<void> { const { db, company } = await here(); await removeYard(db, company, number(id)); done(); }
export async function sayLimit(id: number, code: string, tonnes: string): Promise<boolean> { const { db, company } = await here(), ok = await setLimit(db, company, number(id), words(code, 20), words(tonnes, 20)); done(); return ok; }
/** The difference to LADO's own number in kilograms, or null when it was not understood. */
export async function sayCount(id: number, code: string, tonnes: string): Promise<number | null> { const { db, company, name, who } = await here(), r = await countYard(db, company, name, number(id), words(code, 20), words(tonnes, 20), who); done(); return r; }
export async function saySorted(id: number, from: string, tonnes: string, to: { code: string; tonnes: string }[]): Promise<"bad" | "more" | null> {
  const { db, company, name, who } = await here();
  const r = await sortWaste(db, company, name, number(id), words(from, 20), words(tonnes, 20), (Array.isArray(to) ? to : []).slice(0, 20).map((x) => ({ code: words(x?.code, 20), tonnes: words(x?.tonnes, 20) })), who);
  done();
  return r;
}
