import { after } from "next/server";
import { MAX_BYTES } from "@/core/limits";
import { db } from "@/db";
import { takeFile, type Taken } from "@/db/door";
import { placeWaiting } from "@/db/papers";
import { readWaiting } from "@/db/reading";
import { answer, bytesOf, caller, noKey } from "../door";

const WHY: Record<Extract<Taken, { what: "no" }>["why"], string> = {
  tooBig: "Too big: up to 4 MB and 5000 rows", oldExcel: "An old .xls file: save it as .xlsx", notTable: "Not a kind of file LADO reads", broken: "The file is damaged or locked with a password", noHeadings: "No row with headings was found",
  noRows: "There are headings but nothing under them", scan: "A picture without text", heic: "A HEIC photo: save it as JPEG", mail: "The e-mail could not be opened", empty: "There is nothing inside",
  xml: "An XML file that is neither an e-invoice nor a bank statement", offInvoices: "Invoices are not switched on for this company", noMoney: "Bank statements are given by a person who may see the bank, not with a key",
};
const told = (t: Taken) =>
  t.what === "no" ? { name: t.name, what: t.what, state: "refused", why: WHY[t.why] }
    : t.what === "table" ? { name: t.name, what: t.what, state: t.counts ? "done" : "waits", ...t.counts }
      : t.what === "invoice" ? { name: t.name, what: t.what, state: t.again ? "again" : "waits", invoice: t.id }
      : t.what === "bank" ? { name: t.name, what: t.what, state: "done", added: t.counts.added, known: t.counts.known }
      : { name: t.name, what: t.what, state: t.again ? "again" : t.settled ? "done" : "waits", load: t.loadId };

/** One file, as it is, in the body. For a scale computer, a scanner folder or an export from another program. */
export async function POST(req: Request) {
  const who = await caller(req, "give");
  if (!who) return noKey();
  let name = "";
  try { name = decodeURIComponent(req.headers.get("x-file-name") ?? "").replace(/[\\/\u0000-\u001f]/g, " ").trim().slice(0, 200); } catch { /* not percent-encoded */ }
  if (!name) return answer({ error: "Send the name of the file in X-File-Name, percent-encoded" }, 400);
  const bytes = await bytesOf(req, MAX_BYTES);
  if (!bytes?.length) return answer({ error: "Send the file itself in the body, up to 4 MB" }, 400);
  const base = await db(), files = (await takeFile(base, who.companyId, name, bytes, { straight: true })).map(told);
  if (files.some((f) => f.what === "table" && f.state === "done")) await placeWaiting(base, who.companyId);
  if (files.some((f) => f.what === "paper" && f.state !== "again")) after(() => readWaiting(base, who.companyId));
  return files.every((f) => f.state === "refused") ? answer({ error: "LADO cannot use this file", files }, 422) : answer({ files });
}
