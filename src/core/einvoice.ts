// E-invoices: files a program can read without anybody's eyes. In: Peppol (UBL 2.1) and the Estonian e-arve. Out: Peppol BIS Billing 3.0.

import { at, list, type XmlNode } from "./bank";
import { cleanDate } from "./clean";
import { bareIban, cleanIban } from "./iban";
import { emptyInvoice, type InvoiceData, type Line, type Tax } from "./invoice";
import { cleanAmount, cleanMoney, cleanPrice, fileAmount, fileMoney, filePrice, taxOf } from "./money";

const UNIT_IN: Record<string, string> = { TNE: "t", KGM: "kg", H87: "pcs", C62: "pcs", EA: "pcs", PCE: "pcs", HUR: "h", KMT: "km" };
const UNIT_OUT: Record<string, string> = { t: "TNE", kg: "KGM", pcs: "H87", h: "HUR", km: "KMT" };
/** "tonn", "тн", "Tonnes" are tonnes. */
export function cleanUnit(v: string | null): string {
  const s = (v ?? "").trim().toLowerCase().replace(/\.$/, "");
  if (UNIT_IN[s.toUpperCase()]) return UNIT_IN[s.toUpperCase()];
  if (/^(t|tn|to|mt|ton|tonn|tonni|tonne|tonnes|tons|tonna|tonnas|т|тн|тонна|тонн)$/.test(s)) return "t";
  if (/^(kg|kilo|kilogramm|kilogram|кг)$/.test(s)) return "kg";
  if (/^(tk|gab|gb|pcs|pc|шт|szt|vnt|st|tükk)$/.test(s) || !s) return "pcs";
  return s.slice(0, 12);
}
const TAX_IN: Record<string, Tax> = { S: "home", AA: "home", Z: "free", E: "free", O: "free", K: "eu", AE: "reverse", G: "export" };
const day = (v: string | null) => cleanDate(v?.slice(0, 10) ?? null);
const firstText = (n: XmlNode, ...paths: string[]) => { for (const p of paths) { const v = at(n, p); if (v) return v; } return null; };

function fromUbl(doc: XmlNode, credit: boolean): InvoiceData {
  const s = credit ? -1 : 1, party = list(list(doc.AccountingSupplierParty)[0]?.Party)[0] ?? {}, money = (v: string | null) => { const c = cleanMoney(v); return c === null ? null : s * c; };
  const means = list(doc.PaymentMeans), vatNo = list(party.PartyTaxScheme).map((x) => at(x, "CompanyID")).find((x) => x && /^[A-Z]{2}/i.test(x)) ?? null;
  const lines = list(doc[credit ? "CreditNoteLine" : "InvoiceLine"]).map((l): Line => {
    const qty = cleanAmount(at(l, credit ? "CreditedQuantity" : "InvoicedQuantity")), unit = cleanUnit(((l[credit ? "CreditedQuantity" : "InvoicedQuantity"] as XmlNode | undefined)?.["@unitCode"] as string | undefined) ?? null), base = cleanAmount(at(l, "Price.BaseQuantity")) ?? 1000, price = cleanPrice(at(l, "Price.PriceAmount")), cat = at(l, "Item.ClassifiedTaxCategory.ID") ?? "S";
    return { text: [at(l, "Item.Name"), at(l, "Item.Description"), at(l, "Note"), at(l, "OrderLineReference.OrderReference.ID")].filter((x, i, all) => x && all.indexOf(x) === i).join(", ").slice(0, 300), qty: qty === null ? null : s * qty, unit, price: price === null ? null : Math.round((price * 1000) / (base || 1000)), net: money(at(l, "LineExtensionAmount")) ?? 0, rate: Number(at(l, "Item.ClassifiedTaxCategory.Percent") ?? 0) || 0, tax: TAX_IN[cat] ?? "home", loadId: null, account: null };
  });
  const taxes = list(doc.TaxTotal).map((x) => money(at(x, "TaxAmount"))).filter((x) => x !== null), order = firstText(doc, "OrderReference.ID", "BuyerReference");
  if (order && lines.length && !lines.some((l) => l.text.includes(order))) for (const l of lines) l.text = `${l.text}, ${order}`.slice(0, 300);
  return {
    ...emptyInvoice(), number: at(doc, "ID"), date: day(at(doc, "IssueDate")), due: day(firstText(doc, "DueDate", "PaymentMeans.PaymentDueDate")), party: firstText(party, "PartyLegalEntity.RegistrationName", "PartyName.Name"), code: at(party, "PartyLegalEntity.CompanyID"), vatNo,
    iban: means.map((m) => cleanIban(at(m, "PayeeFinancialAccount.ID")) ?? bareIban(at(m, "PayeeFinancialAccount.ID") ?? "")).find(Boolean) || null, reference: means.map((m) => at(m, "PaymentID")).find(Boolean) ?? null, currency: at(doc, "DocumentCurrencyCode") ?? "EUR",
    net: money(at(doc, "LegalMonetaryTotal.TaxExclusiveAmount")), vat: taxes[0] ?? null, total: money(firstText(doc, "LegalMonetaryTotal.TaxInclusiveAmount", "LegalMonetaryTotal.PayableAmount")), lines,
  };
}
function fromEarve(i: XmlNode): InvoiceData {
  const seller = list((i.InvoiceParties as XmlNode | undefined)?.SellerParty)[0] ?? {}, info = list(i.InvoiceInformation)[0] ?? {}, sum = list(i.InvoiceSumGroup)[0] ?? {}, pay = list(i.PaymentInfo)[0] ?? {}, credit = (list(info.Type)[0]?.["@type"] ?? "") === "CRE";
  const money = (v: string | null) => { const c = cleanMoney(v); return c === null ? null : credit ? -Math.abs(c) : c; }, iban = firstText(pay, "PayToAccount") ?? firstText(seller, "AccountInfo.IBAN", "AccountInfo.AccountNumber");
  const lines = list(i.InvoiceItem).flatMap((x) => list(x.InvoiceItemGroup)).flatMap((g) => list(g.ItemEntry)).map((l): Line => {
    const qty = cleanAmount(at(l, "ItemDetailInfo.ItemAmount")), rate = Number(at(l, "VAT.VATRate") ?? 0) || 0;
    return { text: [at(l, "Description"), at(l, "ItemReserve.InformationContent"), at(l, "BuyerProductId")].filter(Boolean).join(", ").slice(0, 300), qty: qty === null ? null : credit ? -Math.abs(qty) : qty, unit: cleanUnit(at(l, "ItemDetailInfo.ItemUnit")), price: cleanPrice(at(l, "ItemDetailInfo.ItemPrice")), net: money(firstText(l, "ItemSum", "VAT.SumBeforeVAT")) ?? 0, rate, tax: rate ? "home" : "free", loadId: null, account: null };
  });
  const vat = money(firstText(sum, "TotalVATSum", "VAT.VATSum")), total = money(firstText(sum, "TotalSum")), net = money(firstText(sum, "InvoiceSum", "VAT.SumBeforeVAT"));
  return { ...emptyInvoice(), number: at(info, "InvoiceNumber"), date: day(at(info, "InvoiceDate")), due: day(firstText(info, "DueDate") ?? at(pay, "PayDueDate")), party: at(seller, "Name"), code: at(seller, "RegNumber"), vatNo: at(seller, "VATRegNumber"), iban: iban ? (cleanIban(iban) ?? bareIban(iban)) : null, reference: firstText(info, "PaymentReferenceNumber") ?? at(pay, "PaymentRefId"), currency: at(sum, "Currency") ?? "EUR", net, vat: vat ?? (net !== null && total !== null ? total - net : null), total, lines };
}
/** Every invoice in an opened XML file; null when it is something else. */
export function readEInvoice(doc: XmlNode): InvoiceData[] | null {
  if (list(doc.Invoice)[0]?.AccountingSupplierParty) return [fromUbl(list(doc.Invoice)[0], false)];
  if (doc.CreditNote) return [fromUbl(list(doc.CreditNote)[0], true)];
  if (doc.E_Invoice) return list(list(doc.E_Invoice)[0]?.Invoice).map(fromEarve);
  return null;
}

/** What has to stand on every invoice we write. */
export type Own = { name: string; country: string; code: string | null; vatNo: string | null; address: string | null; town: string | null; zip: string | null; iban: string | null; bank: string | null; email: string | null; phone: string | null };
export type Buyer = { name: string; country: string; code: string | null; vatNo: string | null; address: string | null };
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const el = (name: string, v: string | null | undefined, attr = "") => (v ? `<cbc:${name}${attr}>${esc(v)}</cbc:${name}>` : "");
const SCHEME: Record<string, string> = { EE: "0191", LV: "0218", LT: "0200", FI: "0216" };
const CAT: Record<Tax, string> = { home: "S", eu: "K", reverse: "AE", export: "G", free: "E" };
const WHY: Partial<Record<Tax, [string, string]>> = { eu: ["VATEX-EU-IC", "Intra-Community supply"], reverse: ["VATEX-EU-AE", "Reverse charge"], export: ["VATEX-EU-G", "Export outside the EU"], free: ["", "Exempt from VAT"] };

/** What the e-invoice cannot do without. Empty: it can be made. */
export function lacksForE(i: InvoiceData, us: Own, buyer: Buyer): ("ourCode" | "ourVat" | "buyerCode" | "buyerVat" | "iban" | "due")[] {
  return [...(!us.code ? ["ourCode" as const] : []), ...(!us.vatNo && i.lines.some((l) => l.tax !== "free") ? ["ourVat" as const] : []), ...(!buyer.code && !buyer.vatNo ? ["buyerCode" as const] : []), ...(!buyer.vatNo && i.lines.some((l) => l.tax === "eu" || l.tax === "reverse") ? ["buyerVat" as const] : []), ...(!us.iban ? ["iban" as const] : []), ...(!i.due ? ["due" as const] : [])];
}
const VAT_SCHEME: Record<string, string> = { EE: "9931", LV: "9939", LT: "9937", PL: "9945", DE: "9930", FI: "0216", SE: "9955", NL: "9944" };
export function writeUbl(i: InvoiceData, us: Own, buyer: Buyer, delivered: { date: string | null; country: string | null } = { date: null, country: null }): string {
  const credit = (i.total ?? 0) < 0, s = credit ? -1 : 1, cur = ` currencyID="${i.currency}"`, m = (c: number) => fileMoney(s * c), root = credit ? "CreditNote" : "Invoice";
  const party = (p: { name: string; country: string; code: string | null; vatNo: string | null; address: string | null; town?: string | null; zip?: string | null; email?: string | null; phone?: string | null }) => {
    const scheme = p.code && SCHEME[p.country] ? [SCHEME[p.country], p.code] : p.vatNo && VAT_SCHEME[p.country] ? [VAT_SCHEME[p.country], p.vatNo] : null;
    return `<cac:Party>${scheme ? `<cbc:EndpointID schemeID="${scheme[0]}">${esc(scheme[1])}</cbc:EndpointID>` : ""}<cac:PostalAddress>${el("StreetName", p.address)}${el("CityName", p.town)}${el("PostalZone", p.zip)}<cac:Country>${el("IdentificationCode", p.country)}</cac:Country></cac:PostalAddress>${p.vatNo ? `<cac:PartyTaxScheme>${el("CompanyID", p.vatNo)}<cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:PartyTaxScheme>` : ""}<cac:PartyLegalEntity>${el("RegistrationName", p.name)}${el("CompanyID", p.code)}</cac:PartyLegalEntity>${p.email || p.phone ? `<cac:Contact>${el("Telephone", p.phone)}${el("ElectronicMail", p.email)}</cac:Contact>` : ""}</cac:Party>`;
  };
  const groups = new Map<string, { tax: Tax; rate: number; net: number }>();
  for (const l of i.lines) { const k = `${l.tax}${l.rate}`, g = groups.get(k) ?? { tax: l.tax, rate: l.rate, net: 0 }; g.net += l.net; groups.set(k, g); }
  const net = i.lines.reduce((n, l) => n + l.net, 0), vat = [...groups.values()].reduce((n, g) => n + taxOf(g.net, g.rate), 0);
  const cat = (tax: Tax, rate: number, why: boolean) => `${el("ID", CAT[tax])}<cbc:Percent>${rate}</cbc:Percent>${why && WHY[tax] ? `${el("TaxExemptionReasonCode", WHY[tax]![0])}${el("TaxExemptionReason", WHY[tax]![1])}` : ""}<cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme>`;
  return `<?xml version="1.0" encoding="UTF-8"?>
<${root} xmlns="urn:oasis:names:specification:ubl:schema:xsd:${root}-2" xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2" xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2"><cbc:CustomizationID>urn:cen.eu:en16931:2017#compliant#urn:fdc:peppol.eu:2017:poacc:billing:3.0</cbc:CustomizationID><cbc:ProfileID>urn:fdc:peppol.eu:2017:poacc:billing:01:1.0</cbc:ProfileID>${el("ID", i.number)}${el("IssueDate", i.date)}${credit ? "" : el("DueDate", i.due)}${credit ? "<cbc:CreditNoteTypeCode>381</cbc:CreditNoteTypeCode>" : "<cbc:InvoiceTypeCode>380</cbc:InvoiceTypeCode>"}${el("DocumentCurrencyCode", i.currency)}${el("BuyerReference", i.number)}<cac:AccountingSupplierParty>${party(us)}</cac:AccountingSupplierParty><cac:AccountingCustomerParty>${party(buyer)}</cac:AccountingCustomerParty>${delivered.date || delivered.country ? `<cac:Delivery>${el("ActualDeliveryDate", delivered.date)}${delivered.country ? `<cac:DeliveryLocation><cac:Address><cac:Country>${el("IdentificationCode", delivered.country)}</cac:Country></cac:Address></cac:DeliveryLocation>` : ""}</cac:Delivery>` : ""}${us.iban ? `<cac:PaymentMeans><cbc:PaymentMeansCode>30</cbc:PaymentMeansCode>${el("PaymentID", i.reference)}<cac:PayeeFinancialAccount>${el("ID", us.iban)}</cac:PayeeFinancialAccount></cac:PaymentMeans>` : ""}<cac:TaxTotal><cbc:TaxAmount${cur}>${m(vat)}</cbc:TaxAmount>${[...groups.values()].map((g) => `<cac:TaxSubtotal><cbc:TaxableAmount${cur}>${m(g.net)}</cbc:TaxableAmount><cbc:TaxAmount${cur}>${m(taxOf(g.net, g.rate))}</cbc:TaxAmount><cac:TaxCategory>${cat(g.tax, g.rate, true)}</cac:TaxCategory></cac:TaxSubtotal>`).join("")}</cac:TaxTotal><cac:LegalMonetaryTotal><cbc:LineExtensionAmount${cur}>${m(net)}</cbc:LineExtensionAmount><cbc:TaxExclusiveAmount${cur}>${m(net)}</cbc:TaxExclusiveAmount><cbc:TaxInclusiveAmount${cur}>${m(net + vat)}</cbc:TaxInclusiveAmount><cbc:PayableAmount${cur}>${m(net + vat)}</cbc:PayableAmount></cac:LegalMonetaryTotal>${i.lines.map((l, n) => {
    const unit = UNIT_OUT[l.unit] ?? "C62", qty = l.qty === null ? 1000 : s * l.qty, price = l.qty === null || l.price === null ? Math.round((s * l.net * 100_000) / qty) : l.price, tag = credit ? "Credited" : "Invoiced";
    return `<cac:${root}Line><cbc:ID>${n + 1}</cbc:ID><cbc:${tag}Quantity unitCode="${unit}">${fileAmount(qty)}</cbc:${tag}Quantity><cbc:LineExtensionAmount${cur}>${m(l.net)}</cbc:LineExtensionAmount><cac:Item>${el("Name", l.text.slice(0, 200) || "-")}<cac:ClassifiedTaxCategory>${cat(l.tax, l.rate, false)}</cac:ClassifiedTaxCategory></cac:Item><cac:Price><cbc:PriceAmount${cur}>${filePrice(price)}</cbc:PriceAmount></cac:Price></cac:${root}Line>`;
  }).join("")}</${root}>
`;
}

/** What can be told from the words of a PDF without the reading service: accounts, numbers, dates, the total. Every value waits for a person's eyes. */
export function guessInvoice(words: string): Partial<InvoiceData> {
  const text = words.replace(/\u00a0/g, " "), after = (labels: string, value: string) => new RegExp(`(?:${labels})[^\\p{L}\\p{N}\\n]{0,12}(${value})`, "iu").exec(text)?.[1]?.trim() ?? null, date = "\\d{1,2}[./]\\d{1,2}[./]\\d{4}|\\d{4}-\\d\\d-\\d\\d", money = "-?\\d{1,3}(?:[ .,']?\\d{3})*[.,]\\d\\d";
  const iban = [...text.matchAll(/\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{2,4}){3,8}\b/g)].map((m) => cleanIban(m[0])).find(Boolean) ?? null;
  return {
    iban, number: after("invoice\\s*(?:no|nr|number|#)?|arve\\s*(?:nr|number)?|arve-saateleht\\s*nr|rēķin\\S*\\s*nr|счет\\S*\\s*(?:№|n)?", "[A-Z0-9][A-Z0-9/-]{2,24}(?<=\\d[A-Z0-9/-]*)"), date: day(after("invoice date|arve kuupäev|kuupäev|date|datums|дата(?: счета)?", date)?.replace(/\//g, ".") ?? null), due: day(after("due date|maksetähtaeg|maksetähtpäev|apmaksas termiņš|apmaksāt līdz|payment due|срок оплаты", date)?.replace(/\//g, ".") ?? null),
    reference: after("viitenumber|viitenr|reference(?: number| no)?|ссылк\\S*", "\\d{3,20}|RF\\d{2}[A-Z0-9]{2,21}"), vatNo: after("KMKR(?:\\s*(?:nr|number))?|VAT(?:\\s*(?:no|nr|number|reg\\S*))?|PVN(?:\\s*\\S*\\s*nr)?", "[A-Z]{2}\\d{8,12}"), code: after("reg\\S*\\s*(?:nr|no|kood|code|number)|registrikood", "\\d{8,11}"),
    total: cleanMoney(after("total(?: amount)?(?: due| to pay)?|kokku(?: tasuda)?|tasuda|summa kokku|arve summa|kopā(?: apmaksai)?|summa apmaksai|итого(?: к оплате)?|к оплате", `(?:EUR|€)? ?${money}`)),
  };
}
