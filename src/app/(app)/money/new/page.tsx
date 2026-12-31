import type { Metadata } from "next";
import { book, room } from "@/app/ask";
import { typeInvoice } from "@/app/money-actions";
import { session } from "@/app/session";
import { typedLine } from "@/core/invoice-form";
import { usualRate } from "@/core/vat";
import { InvoiceForm } from "@/ui/invoice-form";
import { accountPicks, loadPicks, partyNames, today } from "@/ui/picks";
import { Trail } from "@/ui/trail";

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await session()).t.form.title });
export default async function Page() {
  const { t, lang, company } = await room("invoices", "approve"), b = await book(), rate = usualRate(company.country, today());
  const head = { party: "", code: "", vatNo: "", address: "", country: "", number: "", date: today(), due: "", iban: "", reference: "", net: "", vat: "", total: "" };
  return <div><Trail lang={lang} path={[[t.menu.money, "/money"], [t.money.tabs.in, "/money"]]} here={t.form.title} /><h1 className="mb-7">{t.form.title}</h1><InvoiceForm way="in" lang={lang} rate={rate} start={{ kind: "goods", head, lines: [typedLine({ rate: String(rate) })] }} loads={loadPicks(b)} accounts={await accountPicks(lang)} parties={partyNames(b, "in")} save={typeInvoice} /></div>;
}
