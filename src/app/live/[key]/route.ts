import { db } from "@/db";
import { useKey as openWith } from "@/db/keys";
import { listLoads } from "@/db/work";
import { isLang, LANGS } from "@/text";
import { liveTable } from "../../files";

/** Excel and Google Sheets cannot send a header, so here the key is the address. It opens the table and nothing else. */
export async function GET(req: Request, { params }: RouteContext<"/live/[key]">) {
  const base = await db(), who = await openWith(base, (await params).key, "table");
  if (!who) return new Response("Not found", { status: 404, headers: { "cache-control": "no-store" } });
  const asked = new URL(req.url).searchParams.get("lang"), lang = isLang(asked) ? asked : "en";
  return new Response(liveTable(await listLoads(base, who.companyId), LANGS[lang], lang), { headers: { "content-type": "text/csv; charset=utf-8", "cache-control": "no-store", "referrer-policy": "no-referrer", "x-robots-tag": "noindex" } });
}
