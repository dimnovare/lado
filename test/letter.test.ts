import { describe, expect, test } from "vitest";
import { letterHtml, letterText } from "@/core/letter";
import { LANGS } from "@/text";

const parts = { lang: "en", short: "Your code", title: "Your code for LADO", lines: ["Write it on the page."], code: "048213", foot: ["It works for ten minutes."], home: "https://lado.example" };
describe("a letter", () => {
  test("shows the code whole, so that it can be copied, and loads nothing but the sign of LADO", () => {
    const html = letterHtml(parts);
    expect(html).toContain(">048213<");
    expect(html.match(/src="[^"]*"/g)).toEqual(['src="https://lado.example/mail/mark.png"']);
    expect(html).not.toMatch(/<script|<link|@import|url\(/);
  });
  test("never lets a name become a part of the page", () => {
    const html = letterHtml({ ...parts, title: "<img src=x onerror=alert(1)>", lines: ['"><b>x'], button: { text: "Open", href: 'https://lado.example/"><i>' } });
    expect(html).not.toContain("<img src=x"); expect(html).not.toContain("<b>x"); expect(html).not.toContain("<i>");
  });
  test("says the same without pictures", () => { const text = letterText(parts); for (const s of [parts.title, ...parts.lines, parts.code, ...parts.foot]) expect(text).toContain(s); });
  test("has the code first in the subject, in every language", () => { for (const l of Object.values(LANGS)) expect(l.letter.subject("048213")).toMatch(/^048213/); });
});
