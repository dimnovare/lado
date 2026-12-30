import "server-only";
// The few letters LADO sends by itself. One service sends them; without its key nothing is sent.

const FROM = () => process.env.LADO_MAIL_FROM || "LADO <lado@diipsolutions.eu>";
const safe = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export type Letter = { to: string; subject: string; text: string; replyTo?: string };
export async function sendLetter({ to, subject, text, replyTo }: Letter): Promise<boolean> {
  const key = process.env.RESEND_API_KEY;
  if (!key) return false;
  const html = `<div style="font:16px/1.5 'Segoe UI',Arial,sans-serif;color:#1b2b57;max-width:560px">${text.split("\n\n").map((p) => `<p>${safe(p).replace(/\n/g, "<br>")}</p>`).join("")}</div>`;
  const res = await fetch("https://api.resend.com/emails", { method: "POST", headers: { authorization: `Bearer ${key}`, "content-type": "application/json" }, body: JSON.stringify({ from: FROM(), to: [to], subject, text, html, ...(replyTo && { reply_to: replyTo }) }), signal: AbortSignal.timeout(15_000) });
  return res.ok;
}

/** In both languages, because LADO does not know yet who is asking. */
export async function sendCode(email: string, code: string) {
  const sent = await sendLetter({ to: email, subject: `${code} is your LADO code / код для входа`, text: `${code}\n\nWrite this code on the LADO page to sign in. It works for 10 minutes. If you did not ask for it, do nothing.\n\nВведите этот код на странице LADO, чтобы войти. Он действует 10 минут. Если вы его не запрашивали, ничего делать не нужно.` });
  if (!sent) throw new Error("the code could not be sent");
}
