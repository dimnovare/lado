// Opens a saved e-mail: its text, the tables pasted into it and the files that came with it. Only on the server.

import MsgReader from "@kenjiuno/msgreader";
import PostalMime from "postal-mime";
import type { Cell } from "./clean";

export type Mail = { subject: string; text: string; tables: Cell[][][]; files: { name: string; bytes: Uint8Array }[] };
const MAX_FILES = 30;
/** Pictures of this size inside a letter are signatures and logos, not photos of a paper. */
const LOGO = 60 * 1024;

const ENTITIES: Record<string, string> = { nbsp: " ", amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", "#39": "'" };
const words = (html: string) => html.replace(/<(style|script|head)\b[\s\S]*?<\/\1>/gi, " ").replace(/<br\s*\/?>|<\/(p|div|tr|li|h\d)>/gi, "\n").replace(/<[^>]*>/g, " ")
  .replace(/&(#x?[\da-f]+|\w+);/gi, (all, e: string) => { if (ENTITIES[e]) return ENTITIES[e]; const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : /^#/.test(e) ? Number(e.slice(1)) : NaN; return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : all; })
  .replace(/[^\S\n]+/g, " ").replace(/ ?\n ?/g, "\n").replace(/\n{3,}/g, "\n\n").trim();

/** Tables that hold other tables are only there for the look of a letter; the innermost ones have the data. */
export function tablesIn(html: string): Cell[][][] {
  const inner = html.match(/<table\b(?:(?!<table\b)[\s\S])*?<\/table>/gi) ?? [];
  return inner.map((t) => (t.match(/<tr\b[\s\S]*?(?:<\/tr>|(?=<tr\b)|(?=<\/table>))/gi) ?? []).map((r) => (r.match(/<t[dh]\b[\s\S]*?(?:<\/t[dh]>|(?=<t[dh]\b)|(?=<\/tr>)|$)/gi) ?? []).map((c) => words(c).replace(/\s+/g, " ") || null)))
    .filter((rows) => rows.filter((r) => r.length > 1).length > 1);
}

const isPicture = (b: Uint8Array) => (b[0] === 0xff && b[1] === 0xd8) || (b[0] === 0x89 && b[1] === 0x50) || (b[0] === 0x47 && b[1] === 0x49) || (b[0] === 0x52 && b[1] === 0x49);
const worth = (f: { bytes: Uint8Array; inside: boolean }) => f.bytes.length > 0 && !(isPicture(f.bytes) && f.bytes.length < (f.inside ? LOGO : 3000));

/** null: not an e-mail that can be opened. */
export async function openMail(kind: "eml" | "msg", bytes: Uint8Array): Promise<Mail | null> {
  try {
    if (kind === "eml") {
      const m = await PostalMime.parse(bytes, { forceRfc822Attachments: true });
      const files = m.attachments.map((a) => ({ name: a.filename || (a.mimeType === "message/rfc822" ? "message.eml" : "attachment"), bytes: typeof a.content === "string" ? new TextEncoder().encode(a.content) : new Uint8Array(a.content), inside: a.disposition === "inline" || !!a.related }));
      return { subject: m.subject ?? "", text: (m.text ?? words(m.html ?? "")).trim(), tables: tablesIn(m.html ?? ""), files: files.filter(worth).slice(0, MAX_FILES) };
    }
    const reader = new MsgReader(bytes.slice().buffer), m = reader.getFileData();
    if (m.error) return null;
    const html = m.bodyHtml ?? (m.html ? new TextDecoder().decode(m.html) : "");
    const files = (m.attachments ?? []).filter((a) => !a.innerMsgContent).map((a) => { const got = reader.getAttachment(a); return { name: got.fileName || a.fileName || "attachment", bytes: got.content, inside: !!a.attachmentHidden }; });
    return { subject: m.subject ?? "", text: (m.body ?? words(html)).trim(), tables: tablesIn(html), files: files.filter(worth).slice(0, MAX_FILES) };
  } catch {
    return null;
  }
}
