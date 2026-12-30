// The bank: a payment file going out, a statement coming in, and which payment was for which invoice. LADO never sends a payment. A person gives the file to the bank and signs it there.

import { XMLParser } from "fast-xml-parser";
import { cleanDate, type Cell } from "./clean";
import { partyKey } from "./cards";
import { cleanIban, referenceOk } from "./iban";
import { cleanMoney, fileMoney } from "./money";
import { dictionary, type Table } from "./match";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[c]!);
/** Banks take plain Latin letters. Everything else is written without its marks or left out. */
export const latin = (s: string, most: number) => s.replace(/[ßẞ]/g, "ss").replace(/[łŁ]/g, "l").replace(/[øØ]/g, "o").replace(/[æÆ]/g, "ae").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9 /\-?:().,'+]/g, " ").replace(/\s+/g, " ").trim().slice(0, most);

export type Payment = { id: number; to: string; iban: string; amount: number; reference: string | null; text: string };
export type Payer = { name: string; iban: string };
export const endToEnd = (invoiceId: number) => `LADO-${invoiceId}`;
/** pain.001.001.09, the form the banks of Estonia and Latvia take in 2027. at: 2027-01-15T10:00:00. */
export function paymentFile(who: Payer, pays: Payment[], day: string, at: string): string {
  const sum = fileMoney(pays.reduce((n, p) => n + p.amount, 0)), id = `LADO-${at.replace(/\D/g, "").slice(0, 14)}`;
  const one = (p: Payment) => {
    const ref = p.reference && referenceOk(p.reference) ? p.reference.replace(/\s/g, "").toUpperCase() : null;
    return `<CdtTrfTxInf><PmtId><EndToEndId>${endToEnd(p.id)}</EndToEndId></PmtId><Amt><InstdAmt Ccy="EUR">${fileMoney(p.amount)}</InstdAmt></Amt><Cdtr><Nm>${esc(latin(p.to, 70))}</Nm></Cdtr><CdtrAcct><Id><IBAN>${p.iban}</IBAN></Id></CdtrAcct><RmtInf>${ref ? `<Strd><CdtrRefInf><Tp><CdOrPrtry><Cd>SCOR</Cd></CdOrPrtry>${ref.startsWith("RF") ? "<Issr>ISO</Issr>" : ""}</Tp><Ref>${ref}</Ref></CdtrRefInf></Strd>` : `<Ustrd>${esc(latin(p.text, 140))}</Ustrd>`}</RmtInf></CdtTrfTxInf>`;
  };
  return `<?xml version="1.0" encoding="UTF-8"?>\n<Document xmlns="urn:iso:std:iso:20022:tech:xsd:pain.001.001.09"><CstmrCdtTrfInitn><GrpHdr><MsgId>${id}</MsgId><CreDtTm>${at}</CreDtTm><NbOfTxs>${pays.length}</NbOfTxs><CtrlSum>${sum}</CtrlSum><InitgPty><Nm>${esc(latin(who.name, 70))}</Nm></InitgPty></GrpHdr><PmtInf><PmtInfId>${id}-1</PmtInfId><PmtMtd>TRF</PmtMtd><NbOfTxs>${pays.length}</NbOfTxs><CtrlSum>${sum}</CtrlSum><PmtTpInf><SvcLvl><Cd>SEPA</Cd></SvcLvl></PmtTpInf><ReqdExctnDt><Dt>${day}</Dt></ReqdExctnDt><Dbtr><Nm>${esc(latin(who.name, 70))}</Nm></Dbtr><DbtrAcct><Id><IBAN>${who.iban}</IBAN></Id></DbtrAcct><DbtrAgt><FinInstnId><Othr><Id>NOTPROVIDED</Id></Othr></FinInstnId></DbtrAgt><ChrgBr>SLEV</ChrgBr>${pays.map(one).join("")}</PmtInf></CstmrCdtTrfInitn></Document>\n`;
}

/** One row of a statement. amount: plus came in, minus went out. own: the account it stands on. key: the same row in two statements is one row. */
export type BankRow = { key: string; date: string; amount: number; currency: string; own: string | null; party: string | null; iban: string | null; reference: string | null; text: string; e2e: string | null };
export type XmlNode = Record<string, unknown>;
/** No outside documents, no document types, numbers stay text. */
export const openXml = (xml: string): XmlNode | null => {
  if (/<!DOCTYPE|<!ENTITY/i.test(xml.slice(0, 5000)) || xml.length > 20_000_000) return null;
  try { return new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "@", removeNSPrefix: true, parseTagValue: false, parseAttributeValue: false, trimValues: true, processEntities: true, htmlEntities: true }).parse(xml, true) as XmlNode; } catch { return null; }
};
export const list = (v: unknown): XmlNode[] => (v === undefined || v === null || v === "" ? [] : (Array.isArray(v) ? v : [v]).map((x) => (typeof x === "object" && x !== null ? (x as XmlNode) : { "#text": String(x) })));
/** The text at a path like Amt.InstdAmt; the first of several. */
export function at(n: unknown, path: string): string | null {
  let x: unknown = n;
  for (const p of path.split(".")) { if (Array.isArray(x)) x = x[0]; x = x && typeof x === "object" ? (x as XmlNode)[p] : undefined; }
  if (Array.isArray(x)) x = x[0];
  if (x && typeof x === "object") x = (x as XmlNode)["#text"];
  const s = x === undefined || x === null ? "" : String(x).trim();
  return s || null;
}
const node = (n: unknown, path: string): unknown => path.split(".").reduce<unknown>((x, p) => { const y = Array.isArray(x) ? x[0] : x; return y && typeof y === "object" ? (y as XmlNode)[p] : undefined; }, n);

/** camt.053, version 02 or 08. null: this is not a statement. */
export function readStatement(doc: XmlNode): BankRow[] | null {
  const root = node(doc, "Document.BkToCstmrStmt");
  if (!root) return null;
  const out: BankRow[] = [], seen = new Map<string, number>();
  for (const st of list(node(root, "Stmt"))) {
    const own = cleanIban(at(st, "Acct.Id.IBAN"));
    for (const e of list(st.Ntry)) {
      const plus = at(e, "CdtDbtInd") === "CRDT", date = (at(e, "BookgDt.Dt") ?? at(e, "BookgDt.DtTm") ?? at(e, "ValDt.Dt") ?? "").slice(0, 10), status = at(e, "Sts.Cd") ?? at(e, "Sts");
      if (!/^\d{4}-\d\d-\d\d$/.test(date) || (status && status !== "BOOK")) continue;
      const details = list(e.NtryDtls).flatMap((d) => list(d.TxDtls)), several = details.length > 1 && details.every((d) => at(d, "Amt") ?? at(d, "AmtDtls.TxAmt.Amt"));
      (several ? details : [details[0] ?? {}]).forEach((d) => {
        const amount = cleanMoney(several ? (at(d, "Amt") ?? at(d, "AmtDtls.TxAmt.Amt")) : at(e, "Amt")), other = plus ? "Dbtr" : "Cdtr";
        if (amount === null) return;
        const ref = at(d, "RmtInf.Strd.CdtrRefInf.Ref"), text = list(node(d, "RmtInf.Ustrd")).map((x) => at(x, "#text")).filter(Boolean).join(" ") || (at(e, "AddtlNtryInf") ?? "");
        const bank = at(d, "Refs.AcctSvcrRef") ?? at(e, "AcctSvcrRef") ?? at(e, "NtryRef"), e2e = at(d, "Refs.EndToEndId");
        const party = at(d, `RltdPties.${other}.Pty.Nm`) ?? at(d, `RltdPties.${other}.Nm`), iban = cleanIban(at(d, `RltdPties.${other}Acct.Id.IBAN`));
        let key = [own, date, plus ? amount : -amount, bank ?? `${party ?? ""} ${iban ?? ""} ${ref ?? ""} ${text}`].join("|");
        const n = (seen.get(key) ?? 0) + 1; seen.set(key, n); if (n > 1) key += `|${n}`;
        out.push({ key: key.slice(0, 400), date, amount: plus ? amount : -amount, currency: node(e, "Amt.@Ccy") ? String(node(e, "Amt.@Ccy")) : "EUR", own, party, iban, reference: ref, text: text.slice(0, 500), e2e: e2e === "NOTPROVIDED" ? null : e2e });
      });
    }
  }
  return out;
}

type BankKey = "date" | "amount" | "side" | "party" | "iban" | "reference" | "text" | "currency" | "bankRef" | "own";
/** Statements saved as a table. */
export const BANK = dictionary<BankKey>({
  date: ["date", "booking date", "transaction date", "kuupäev", "datums", "дата", "дата операции"], amount: ["amount", "sum", "summa", "сумма", "sum eur"],
  side: ["debit credit", "debit credit d c", "d c", "deebet kreedit", "deebet kreedit d c", "deebet kreedit d k", "debets kredits", "дебет кредит"],
  party: ["beneficiary payer", "payer beneficiary", "beneficiary", "counterparty", "saaja maksja", "saaja maksja nimi", "saaja maksja nimi", "saņēmējs maksātājs", "maksja nimi", "получатель плательщик"],
  iban: ["counterparty account", "beneficiary account", "payer beneficiary account", "saaja maksja konto", "saaja maksja konto", "saņēmēja maksātāja konts", "счет получателя"], reference: ["reference number", "reference", "viitenumber", "viitenr", "atsauces numurs", "номер ссылки"],
  text: ["details", "description", "explanation", "selgitus", "detaļas", "maksājuma mērķis", "пояснение", "назначение платежа"], currency: ["currency", "valuuta", "valūta", "валюта"], bankRef: ["archive id", "transaction id", "transfer reference", "arhiveerimistunnus", "arhīva kods", "архивный признак"], own: ["client account", "account", "kliendi konto", "konto", "klienta konts", "счет клиента"],
});
/** null: the table is not a statement. */
export function tableToRows(t: Table): BankRow[] | null {
  const m = BANK.matchColumns(t).map((x) => x.field), col = (r: Cell[], f: BankKey) => { const i = m.indexOf(f); return i < 0 ? null : r[i]; };
  if (!m.includes("date") || !m.includes("amount") || !(m.includes("party") || m.includes("text")) || !(m.includes("side") || m.includes("iban") || m.includes("bankRef"))) return null;
  const word = (v: Cell) => (v === null ? null : String(v).trim() || null), seen = new Map<string, number>();
  return t.rows.flatMap((r) => {
    const date = cleanDate(col(r, "date")), raw = cleanMoney(col(r, "amount")), side = word(col(r, "side"))?.toUpperCase();
    if (!date || raw === null || raw === 0) return [];
    const amount = side ? (/^(D|DEB|Д)/.test(side) ? -Math.abs(raw) : Math.abs(raw)) : raw, party = word(col(r, "party")), text = word(col(r, "text")) ?? "", reference = word(col(r, "reference")), own = cleanIban(col(r, "own"));
    if (!party && /balance|saldo|jääk|algsaldo|lõppsaldo|atlikums|остаток|käive|turnover/i.test(text)) return [];
    let key = [own, date, amount, word(col(r, "bankRef")) ?? `${party ?? ""} ${reference ?? ""} ${text}`].join("|");
    const n = (seen.get(key) ?? 0) + 1; seen.set(key, n); if (n > 1) key += `|${n}`;
    return [{ key: key.slice(0, 400), date, amount, currency: word(col(r, "currency")) ?? "EUR", own, party, iban: cleanIban(col(r, "iban")), reference, text: text.slice(0, 500), e2e: null }];
  });
}

export type OpenInvoice = { id: number; way: "in" | "out"; number: string | null; party: string | null; iban: string | null; reference: string | null; left: number };
export type Fit = { sure: { id: number; amount: number }[] } | { maybe: number[] };
const squash = (s: string) => s.toUpperCase().replace(/[^\p{L}\p{N}]/gu, "").replace(/^0+/, "");
/** Which invoices a payment was for. sure: a number says so and the money is not more than what is open. maybe: only the sum or the name fits, so a person is asked. */
export function fit(row: BankRow, open: OpenInvoice[]): Fit {
  const money = Math.abs(row.amount), mine = open.filter((i) => i.left > 0 && (i.way === "out") === row.amount > 0), one = (i: OpenInvoice, amount = Math.min(money, i.left)) => ({ sure: [{ id: i.id, amount }] });
  const byId = mine.find((i) => row.e2e === endToEnd(i.id));
  if (byId && money <= byId.left) return one(byId);
  const byRef = row.reference ? mine.filter((i) => i.reference && squash(i.reference) === squash(row.reference!)) : [];
  if (byRef.length === 1 && money <= byRef[0].left) return one(byRef[0]);
  const same = (i: OpenInvoice) => (!!i.iban && i.iban === row.iban) || (!!i.party && !!row.party && partyKey(i.party) === partyKey(row.party));
  const words = new Set(row.text.split(/[^\p{L}\p{N}/-]+/u).flatMap((w) => [w, ...w.split(/[-/]/)]).map(squash).filter((w) => w.length >= 3)), flat = squash(row.text);
  const byNumber = mine.filter((i) => { const n = i.number ? squash(i.number) : ""; return n.length >= 3 && (words.has(n) || (n.length >= 6 && flat.includes(n))); }).filter((i) => same(i) || i.left === money);
  if (byNumber.length && byNumber.reduce((n, i) => n + i.left, 0) === money) return { sure: byNumber.map((i) => ({ id: i.id, amount: i.left })) };
  if (byNumber.length === 1 && money < byNumber[0].left) return one(byNumber[0]);
  const near = [...byNumber, ...byRef, ...mine.filter((i) => same(i) && i.left === money), ...mine.filter((i) => i.left === money), ...mine.filter(same)];
  return { maybe: [...new Set(near.map((i) => i.id))].slice(0, 5) };
}
