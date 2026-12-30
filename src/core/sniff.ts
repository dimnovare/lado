// What a file really is, by its first bytes. Its name is only believed when the bytes say nothing.

export type Sort = "jpeg" | "png" | "webp" | "heic" | "pdf" | "eml" | "msg" | "xml" | "table";
export const PICTURES = { jpeg: "image/jpeg", png: "image/png", webp: "image/webp" } as const;

export function sortOf(name: string, b: Uint8Array): Sort {
  const at = (from: number, s: string) => [...s].every((c, i) => b[from + i] === c.charCodeAt(0));
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpeg";
  if (b[0] === 0x89 && at(1, "PNG")) return "png";
  if (at(0, "RIFF") && at(8, "WEBP")) return "webp";
  if (at(4, "ftyp") && /^(heic|heix|heif|mif1|msf1|hevc|avif)/.test(String.fromCharCode(...b.slice(8, 12)))) return "heic";
  if (at(0, "%PDF")) return "pdf";
  // An old Excel file and an Outlook letter start alike. Only the letter has parts named "__properties".
  if (b[0] === 0xd0 && b[1] === 0xcf) return Buffer.from(b.buffer, b.byteOffset, b.byteLength).includes(Buffer.from("__properties_version1.0", "utf16le")) ? "msg" : "table";
  const top = new TextDecoder("latin1").decode(b.slice(0, 4000));
  if (/^(\xef\xbb\xbf)?\s*<\?xml|^(\xef\xbb\xbf)?\s*<(\w+:)?(Invoice|CreditNote|E_Invoice|Document)[\s>]/.test(top)) return "xml";
  if (/^[\w-]+: ?\S/.test(top) && /^(from|received|date|subject|mime-version|message-id|return-path): /im.test(top) && (/\.eml$/i.test(name) || /^mime-version: |^message-id: /im.test(top))) return "eml";
  return "table";
}
