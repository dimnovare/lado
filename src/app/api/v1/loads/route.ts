import { giveLoad, takeLoads } from "@/core/api";
import { stepFor } from "@/core/check";
import { isRegister } from "@/core/registers";
import { db } from "@/db";
import { placeWaiting } from "@/db/papers";
import { listCards, listLoads, takeFromProgram } from "@/db/work";
import { answer, bodyOf, caller, noKey } from "../door";

export async function POST(req: Request) {
  const who = await caller(req, "give");
  if (!who) return noKey();
  const body = await bodyOf(req);
  if (body === undefined) return answer({ error: "Send JSON, up to 1 MB" }, 400);
  const got = takeLoads(body);
  if ("faults" in got) return answer({ error: "Nothing was saved", faults: got.faults }, 422);
  const base = await db(), counts = await takeFromProgram(base, who.companyId, who.sourceId, got.loads);
  await placeWaiting(base, who.companyId);
  return answer(counts);
}

export async function GET(req: Request) {
  const who = await caller(req, "take");
  if (!who) return noKey();
  const q = new URL(req.url).searchParams, register = q.get("register"), step = q.get("step");
  if ((register !== null && !isRegister(register)) || (step !== null && (!register || !["waits", "ready", "sent"].includes(step)))) return answer({ error: "No such register or step" }, 404);
  const base = await db(), [loads, cards] = await Promise.all([listLoads(base, who.companyId), listCards(base, who.companyId)]);
  const mine = register === null ? loads : loads.filter((l) => l.registers.includes(register) && (step === null || stepFor(register, l) === step));
  return answer({ loads: mine.map((l) => giveLoad(l, cards)) });
}
