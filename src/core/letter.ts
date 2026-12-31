// How a letter from LADO looks: a white note on the desk with its two copies underneath, like everything else in LADO.
// Mail programs understand only old HTML, so there are tables, every style stands on its own element, and Outlook gets a fixed width.

const INK = "#1b2b57", SOFT = "#52607f", DESK = "#edf1f8", ACT = "#2a47a3", TINT = "#e1e8f9", LINE = "#d3dbea";
const TEXT = "font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;", NUMBERS = "font-family:Consolas,'SF Mono',Menlo,'Courier New',monospace;";
const T = 'role="presentation" cellpadding="0" cellspacing="0" border="0"';
export const safe = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export type LetterParts = {
  lang: string;
  /** What a mail program shows beside the subject. */
  short: string;
  title: string;
  lines: string[];
  /** A code to write down, large enough to be read from a phone on the table. */
  code?: string;
  button?: { text: string; href: string };
  /** Small words under the line. */
  foot: string[];
  /** Where the picture of the name stands. */
  home: string;
};

export function letterHtml({ lang, short, title, lines, code, button, foot, home }: LetterParts): string {
  const p = (s: string, size: number, color: string, top: number) => `<p style="margin:${top}px 0 0;${TEXT}font-size:${size}px;line-height:${Math.round(size * 1.5)}px;color:${color};">${safe(s).replace(/\n/g, "<br>")}</p>`;
  const copy = (side: number, color: string) => `<table ${T} width="100%"><tr><td width="${side}" style="font-size:0;line-height:0;">&nbsp;</td><td height="9" bgcolor="${color}" style="height:9px;font-size:0;line-height:0;border-radius:0 0 10px 10px;">&nbsp;</td><td width="${side}" style="font-size:0;line-height:0;">&nbsp;</td></tr></table>`;
  return `<!doctype html>
<html lang="${safe(lang)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light only"><meta name="format-detection" content="telephone=no,date=no,address=no,email=no"><title>${safe(title)}</title>
<style>:root{color-scheme:light only}@media (max-width:600px){.edge{padding:20px 12px 28px!important}.in{padding:26px 22px 28px!important}.code{font-size:36px!important;letter-spacing:8px!important}}</style></head>
<body style="margin:0;padding:0;background:${DESK};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;font-size:1px;line-height:1px;color:${DESK};">${safe(short)}${"&#847;&zwnj;&nbsp;".repeat(60)}</div>
<table ${T} width="100%" bgcolor="${DESK}" style="background:${DESK};"><tr><td class="edge" align="center" style="padding:36px 16px 44px;">
<!--[if mso]><table ${T} width="520"><tr><td><![endif]-->
<table ${T} width="100%" style="max-width:520px;">
<tr><td style="padding:0 4px 18px;"><table ${T}><tr><td style="padding-right:10px;"><img src="${safe(home)}/mail/mark.png" width="34" height="34" alt="" style="display:block;border:0;"></td><td style="${TEXT}font-size:24px;line-height:34px;font-weight:800;letter-spacing:1px;color:${INK};">LADO</td></tr></table></td></tr>
<tr><td class="in" bgcolor="#ffffff" align="left" style="padding:34px 36px 36px;background:#ffffff;border:1px solid ${LINE};border-radius:12px;">
<h1 style="margin:0;${TEXT}font-size:27px;line-height:34px;font-weight:700;color:${INK};">${safe(title)}</h1>
${lines.map((l, i) => p(l, 17, INK, i ? 12 : 10)).join("\n")}
${code ? `<table ${T} width="100%" style="margin-top:24px;"><tr><td class="code" align="center" bgcolor="${TINT}" style="padding:22px 8px 22px 18px;background:${TINT};border-radius:10px;${NUMBERS}font-size:42px;line-height:48px;font-weight:700;letter-spacing:10px;white-space:nowrap;color:${ACT};">${safe(code)}</td></tr></table>` : ""}
${button ? `<table ${T} style="margin-top:26px;"><tr><td align="center" bgcolor="${ACT}" style="background:${ACT};border-radius:10px;"><a href="${safe(button.href)}" style="display:inline-block;padding:14px 28px;${TEXT}font-size:17px;line-height:24px;font-weight:700;color:#ffffff;text-decoration:none;mso-padding-alt:0;"><!--[if mso]><i style="mso-font-width:250%;mso-text-raise:21pt" hidden>&emsp;</i><![endif]-->${safe(button.text)}<!--[if mso]><i style="mso-font-width:250%" hidden>&emsp;</i><![endif]--></a></td></tr></table>` : ""}
${foot.length ? `<table ${T} width="100%" style="margin-top:26px;border-top:1px solid ${LINE};"><tr><td style="padding-top:4px;">${foot.map((l) => p(l, 15, SOFT, 12)).join("")}</td></tr></table>` : ""}
</td></tr>
<tr><td>${copy(12, "#a9b8e0")}${copy(26, "#cdd7ef")}</td></tr>
<tr><td align="center" style="padding-top:22px;"><a href="${safe(home)}" style="${TEXT}font-size:14px;line-height:20px;color:${SOFT};text-decoration:none;">${safe(home.replace(/^https?:\/\//, ""))}</a></td></tr>
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr></table></body></html>`;
}
/** The same letter for programs that show no pictures and no colours. */
export const letterText = ({ title, lines, code, button, foot, home }: LetterParts) => [title, ...lines, code, button && `${button.text}: ${button.href}`, ...foot, `LADO, ${home}`].filter(Boolean).join("\n\n");
