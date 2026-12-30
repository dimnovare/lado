// One page of plain text as a PDF. Only for the practice company: its papers have to look like papers.

import { latin } from "./bank";

export type PdfLine = [text: string, x: number, y: number, size?: number, bold?: boolean];
export function simplePdf(lines: PdfLine[], rules: [x1: number, y1: number, x2: number, y2: number][] = []): Uint8Array {
  const safe = (s: string) => latin(s, 200).replace(/[\\()]/g, "\\$&"), y = (v: number) => 842 - v;
  const body = [...rules.map(([a, b, c, d]) => `0.6 w ${a} ${y(b)} m ${c} ${y(d)} l S`), ...lines.map(([t, x, top, size = 11, bold]) => `BT /F${bold ? 2 : 1} ${size} Tf ${x} ${y(top)} Td (${safe(t)}) Tj ET`)].join("\n");
  const objects = ["<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids [3 0 R] /Count 1 >>", "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> >>", `<< /Length ${body.length} >>\nstream\n${body}\nendstream`, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>", "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>"];
  let out = "%PDF-1.4\n"; const at: number[] = [];
  objects.forEach((o, i) => { at.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const start = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${at.map((a) => `${String(a).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`;
  return new TextEncoder().encode(out);
}
