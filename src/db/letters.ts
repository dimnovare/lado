import "server-only";
// The few letters LADO sends by itself. One service sends them; without its key nothing is sent.

import { letterHtml, letterText, type LetterParts } from "@/core/letter";
import { LANGS, type Lang } from "@/text";

const FROM = () => process.env.LADO_MAIL_FROM || "LADO <lado@diipsolutions.eu>";
const home = () => (process.env.LADO_URL || "http://localhost:3500").replace(/\/$/, "");

export type Letter = { to: string; subject: string; replyTo?: string } & Omit<LetterParts, "home">;
export async function sendLetter({ to, subject, replyTo, ...parts }: Letter): Promise<boolean> {
  const key = process.env.RESEND_API_KEY, letter = { ...parts, home: home() };
  if (!key) return false;
  const res = await fetch("https://api.resend.com/emails", { method: "POST", headers: { authorization: `Bearer ${key}`, "content-type": "application/json" }, body: JSON.stringify({ from: FROM(), to: [to], subject, text: letterText(letter), html: letterHtml(letter), ...(replyTo && { reply_to: replyTo }) }), signal: AbortSignal.timeout(15_000) });
  return res.ok;
}

export const codeLetter = (code: string, lang: Lang): Omit<Letter, "to"> => {
  const x = LANGS[lang].letter;
  return { lang, subject: x.subject(code), short: x.short, title: x.title, lines: [x.lead], code, foot: [x.time, x.other] };
};
/** In the language of the page on which the code was asked for. */
export async function sendCode(email: string, code: string, lang: Lang) {
  if (!(await sendLetter({ to: email, ...codeLetter(code, lang) }))) throw new Error("the code could not be sent");
}
