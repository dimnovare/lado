import { book, number, room } from "@/app/ask";
import { lacksForE, writeUbl } from "@/core/einvoice";
import { ownOf } from "@/db/money";

/** The invoice as an e-invoice file, for the buyer's own program or an operator. */
export async function GET(_: Request, { params }: RouteContext<"/money/[id]/file.xml">) {
  await room("invoices", "money");
  const b = await book(), id = number((await params).id), one = b.invoices.find((x) => x.id === id && x.way === "out");
  if (!one) return new Response(null, { status: 404 });
  const us = ownOf(b.company), buyer = { name: one.party ?? "", country: one.country ?? "", code: one.code, vatNo: one.vatNo, address: one.address };
  if (lacksForE(one, us, buyer).length) return new Response(null, { status: 404 });
  const last = b.loads.filter((l) => one.lines.some((x) => x.loadId === l.id)).map((l) => l.date).filter(Boolean).sort().at(-1) ?? null;
  return new Response(writeUbl(one, us, buyer, { date: last, country: one.country }), { headers: { "content-type": "application/xml; charset=utf-8", "x-content-type-options": "nosniff", "cache-control": "private, no-store", "content-disposition": `attachment; filename="invoice-${one.number}.xml"` } });
}
