import { db } from "@/db";
import { getPaper, getPaperFile } from "@/db/papers";
import { session } from "@/app/session";

/** The picture itself. It is never run as a page: letters are shown as plain text, and nothing inside may load anything. */
export async function GET(_: Request, { params }: RouteContext<"/paper/[id]/file">) {
  const { company, may } = await session(), base = await db();
  const id = Number((await params).id), paper = Number.isSafeInteger(id) ? await getPaper(base, company.id, id) : undefined;
  // An invoice shows prices, so somebody who only looks at loads does not get it.
  const file = paper && (paper.kind !== "invoice" || may("approve")) ? await getPaperFile(base, company.id, id) : null;
  if (!file) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(file.bytes), { headers: {
    "content-type": file.type === "text/plain" ? "text/plain; charset=utf-8" : file.type, "x-content-type-options": "nosniff", "cache-control": "private, max-age=3600",
    "content-disposition": `inline; filename*=UTF-8''${encodeURIComponent(file.name)}`, ...(file.type !== "application/pdf" && { "content-security-policy": "default-src 'none'; sandbox" }),
  } });
}
