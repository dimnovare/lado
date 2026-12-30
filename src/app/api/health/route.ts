import { sql } from "drizzle-orm";
import { db } from "@/db";

/** For a watcher. Asked often, it answers without waking the database, which costs money while it is awake. ?db=1 asks the database too: a few times a day is enough. */
export async function GET(req: Request) {
  let ok = true;
  if (new URL(req.url).searchParams.has("db")) try { await (await db()).execute(sql`select 1`); } catch { ok = false; }
  return Response.json({ ok, version: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? "local" }, { status: ok ? 200 : 503, headers: { "cache-control": "no-store" } });
}
