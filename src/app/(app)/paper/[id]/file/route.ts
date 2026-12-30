import { db } from "@/db";
import { getPaperFile } from "@/db/papers";
import { paperOf, session } from "@/app/session";

/** The picture itself. It is never run as a page: letters are shown as plain text, and nothing inside may load anything. */
export async function GET(_: Request, { params }: RouteContext<"/paper/[id]/file">) {
  const [{ company }, paper] = await Promise.all([session(), params.then((p) => paperOf(p.id))]);
  const file = paper && (await getPaperFile(await db(), company.id, paper.id));
  if (!file) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(file.bytes), { headers: {
    "content-type": file.type === "text/plain" ? "text/plain; charset=utf-8" : file.type, "x-content-type-options": "nosniff", "cache-control": "private, max-age=3600",
    "content-disposition": `inline; filename*=UTF-8''${encodeURIComponent(file.name)}`, ...(file.type !== "application/pdf" && { "content-security-policy": "default-src 'none'; sandbox" }),
  } });
}
