import { stepFor } from "@/core/check";
import { pakisFile, pakisReport } from "@/core/pakis";
import { REGISTERS } from "@/core/registers";
import { db } from "@/db";
import { listCards, listOutlets } from "@/db/work";
import { registerFile } from "@/app/files";
import { companyLoads, session } from "@/app/session";

const nothing = () => new Response("Not found", { status: 404 });

/** pistrik.xlsx: the loads that are ready for PISTRIK. pakis-2027.csv: the yearly file in the form PAKIS reads. */
export async function GET(_: Request, { params }: RouteContext<"/send/[file]">) {
  const [{ t, lang, company }, loads, { file }] = await Promise.all([session(), companyLoads(), params]);
  const base = await db(), cards = await listCards(base, company.id);
  const year = /^pakis-(20\d\d)\.csv$/.exec(file);
  if (year) {
    const report = pakisReport(loads, Number(year[1]), cards, (await listOutlets(base, company.id)).PAKIS.recovery);
    if (!report.ready) return nothing();
    return new Response(pakisFile(report), { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="lado-${file}"`, "cache-control": "no-store" } });
  }
  const register = REGISTERS.find((r) => r !== "PAKIS" && file === `${r.toLowerCase()}.xlsx`);
  const ready = register ? loads.filter((l) => l.registers.includes(register) && stepFor(register, l) === "ready") : [];
  return register && ready.length ? registerFile(register, ready, cards, t, lang) : nothing();
}
