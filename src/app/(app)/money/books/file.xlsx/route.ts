import { book, room } from "@/app/ask";
import { booksFile } from "@/app/files";
import { balance } from "@/core/books";
import { monthOf, vatRows } from "@/core/vat";
import { db } from "@/db";
import { chartOf, entries } from "@/db/money";

/** Entries, accounts and VAT rows of one month, for the bookkeeper or for another program. */
export async function GET(req: Request) {
  const { t, lang, company } = await room("books", "money"), month = new URL(req.url).searchParams.get("month") ?? "";
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return new Response(null, { status: 404 });
  const b = await book(), base = await db(), [all, chart] = await Promise.all([entries(base, company.id, b), chartOf(base, company.id)]);
  return booksFile({ month, chart, entries: all.filter((e) => e.date.startsWith(month)).sort((a, c) => a.date.localeCompare(c.date)), sums: balance(all, month, month), vat: vatRows(b.invoices.filter((i) => i.step === "yes" && monthOf(i) === month), company.country) }, t, lang);
}
