import "server-only";
import { MAX_BODY } from "@/core/api";
import { db } from "@/db";
import { useKey as openWith, type May } from "@/db/keys";

export const answer = (body: object, status = 200) => Response.json(body, { status, headers: { "cache-control": "no-store" } });

/** Who is calling, by the key in the Authorization header. Never says why a key does not fit. */
export const caller = async (req: Request, ...may: May[]) => openWith(await db(), /^Bearer\s+(\S+)$/i.exec(req.headers.get("authorization") ?? "")?.[1], ...may);
export const noKey = () => Response.json({ error: "The key is wrong, was taken away, or is meant for something else" }, { status: 401, headers: { "www-authenticate": "Bearer", "cache-control": "no-store" } });

/** undefined: nothing, or bigger than most. */
export async function bytesOf(req: Request, most: number): Promise<Uint8Array | undefined> {
  if (!req.body || Number(req.headers.get("content-length") ?? 0) > most) return undefined;
  const parts: Uint8Array[] = [];
  let size = 0;
  for await (const part of req.body as unknown as AsyncIterable<Uint8Array>) { size += part.length; if (size > most) return undefined; parts.push(part); }
  return Buffer.concat(parts);
}

/** undefined: not JSON, or bigger than a program ever needs. */
export async function bodyOf(req: Request): Promise<unknown> {
  const bytes = await bytesOf(req, MAX_BODY);
  try { return bytes && JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)); } catch { return undefined; }
}
