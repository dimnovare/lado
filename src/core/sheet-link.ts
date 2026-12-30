// Fetches one sheet of Google Sheets by its ordinary link. The sheet must be open to anyone who has the link.

import { MAX_BYTES } from "./limits";

export type SheetError = "notSheet" | "closed" | "noAnswer" | "tooBig";

/** The address of the same sheet as CSV. Anything that is not Google Sheets gives null, so LADO never opens other addresses. */
export function csvAddress(link: string): string | null {
  let u: URL;
  try { u = new URL(link.trim()); } catch { return null; }
  if (u.protocol !== "https:" || u.hostname !== "docs.google.com" || u.port || u.username) return null;
  const gid = /(?:^|[#&?])gid=(\d{1,12})/.exec(`${u.search}${u.hash}`)?.[1];
  const shared = /^\/spreadsheets\/(?:u\/\d+\/)?d\/e\/([\w-]{20,200})(?:\/|$)/.exec(u.pathname);
  if (shared) return `https://docs.google.com/spreadsheets/d/e/${shared[1]}/pub?output=csv${gid ? `&single=true&gid=${gid}` : ""}`;
  const own = /^\/spreadsheets\/(?:u\/\d+\/)?d\/([\w-]{20,200})(?:\/|$)/.exec(u.pathname);
  return own ? `https://docs.google.com/spreadsheets/d/${own[1]}/export?format=csv${gid ? `&gid=${gid}` : ""}` : null;
}

const allowed = (u: URL) => u.protocol === "https:" && !u.port && (u.hostname === "docs.google.com" || u.hostname.endsWith(".googleusercontent.com"));

/** Google names the file "Loading plan - January.csv" after the sheet. */
function nameIn(header: string | null): string {
  const m = /filename\*=UTF-8''([^;]+)/i.exec(header ?? "");
  try { return m ? decodeURIComponent(m[1]).replace(/\.csv$/i, "").slice(0, 80) : ""; } catch { return ""; }
}

export async function fetchSheet(link: string, get: typeof fetch = fetch): Promise<{ bytes: Uint8Array; name: string } | SheetError> {
  const first = csvAddress(link);
  if (!first) return "notSheet";
  try {
    let at = new URL(first);
    for (let hop = 0; hop < 6; hop++) {
      const res = await get(at, { redirect: "manual", signal: AbortSignal.timeout(20_000), cache: "no-store" });
      const next = res.headers.get("location");
      if (res.status >= 300 && res.status < 400 && next) {
        at = new URL(next, at);
        // A closed sheet leads to the sign-in page. LADO does not go there.
        if (!allowed(at)) return "closed";
        continue;
      }
      if ([401, 403, 404, 410].includes(res.status)) return "closed";
      if (!res.ok || !res.body) return "noAnswer";
      if (!/csv|plain/.test(res.headers.get("content-type") ?? "")) return "closed";
      const parts: Uint8Array[] = [];
      let size = 0;
      for await (const part of res.body as unknown as AsyncIterable<Uint8Array>) { size += part.length; if (size > MAX_BYTES) return "tooBig"; parts.push(part); }
      return { bytes: new Uint8Array(Buffer.concat(parts)), name: nameIn(res.headers.get("content-disposition")) };
    }
    return "noAnswer";
  } catch {
    return "noAnswer";
  }
}
