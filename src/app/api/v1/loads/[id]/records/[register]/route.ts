import { isRegister } from "@/core/registers";
import { db } from "@/db";
import { listLoads, saveRecord } from "@/db/work";
import { answer, bodyOf, caller, noKey } from "../../../../door";

export async function PUT(req: Request, { params }: RouteContext<"/api/v1/loads/[id]/records/[register]">) {
  const who = await caller(req, "take");
  if (!who) return noKey();
  const { id, register } = await params, base = await db();
  const load = (await listLoads(base, who.companyId)).find((l) => String(l.id) === id);
  if (!load || !isRegister(register) || !load.registers.includes(register)) return answer({ error: "No such load, or this register does not need it" }, 404);
  const body = await bodyOf(req);
  if (body === undefined) return answer({ error: "Send JSON" }, 400);
  const number = (body as { number?: unknown } | null)?.number;
  if (typeof number !== "string" || !number.trim() || number.trim().length > 60) return answer({ error: "number has to be a text of 1 to 60 characters" }, 422);
  await saveRecord(base, who.companyId, load.id, register, number);
  return answer({ id: load.id, register, number: number.trim() });
}
