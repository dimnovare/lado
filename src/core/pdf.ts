// Reads a PDF made by a program: a list of loads, or one ticket per page with "Weight: 23 400 kg" lines.
// A scanned page is a picture without text. LADO says so and does not guess.

import { isTotal, type Cell } from "./clean";
import type { Dictionary, Table } from "./match";

type Piece = { x0: number; x1: number; text: string };
type Line = { page: number; y: number; h: number; cells: Piece[] };
export type PdfItem = { str: string; x: number; y: number; w: number; h: number };

const TOTAL = /^(total|sum|summa|kokku|kopa|итого|всего|razem|gesamt)\b|^kopā/iu;
const MAX_PAGES = 60;

/** Words at one height make a line; words close to each other make a cell. */
export function linesOf(items: PdfItem[], page = 0): Line[] {
  const lines: { y: number; h: number; items: PdfItem[] }[] = [];
  for (const it of [...items].filter((i) => i.str.trim()).sort((a, b) => b.y - a.y || a.x - b.x)) {
    const line = lines.find((l) => Math.abs(l.y - it.y) <= Math.max(2, Math.min(l.h, it.h) * 0.35));
    if (line) line.items.push(it); else lines.push({ y: it.y, h: it.h || 10, items: [it] });
  }
  return lines.map(({ y, h, items }) => {
    const cells: Piece[] = [];
    for (const it of items.sort((a, b) => a.x - b.x)) {
      const last = cells.at(-1), gap = last ? it.x - last.x1 : Infinity;
      if (last && gap < h * 0.7) { last.text += (gap > h * 0.08 && !/\s$/.test(last.text) ? " " : "") + it.str; last.x1 = Math.max(last.x1, it.x + it.w); }
      else cells.push({ x0: it.x, x1: it.x + it.w, text: it.str });
    }
    return { page, y, h, cells: cells.map((c) => ({ ...c, text: c.text.replace(/\s+/g, " ").trim() })) };
  });
}

/** Left-aligned, right-aligned and centred columns all share at least one edge or the middle with their heading. */
const nearest = (c: Piece, heads: Piece[]) => {
  const far = heads.map((h) => Math.min(Math.abs(c.x0 - h.x0), Math.abs(c.x1 - h.x1), Math.abs((c.x0 + c.x1 - h.x0 - h.x1) / 2)));
  return far.indexOf(Math.min(...far));
};

function asTable(lines: Line[], words: Dictionary): Table | null {
  const score = (l: Line) => l.cells.filter((c) => words.knows(c.text)).length;
  const top = lines.reduce((best, l, i) => (score(l) > (best < 0 ? 2 : score(lines[best])) ? i : best), -1);
  if (top < 0) return null;
  const heads = lines[top].cells.map((c) => ({ ...c }));
  const title = lines[top].cells.map((c) => c.text).join("|");
  let from = top + 1;
  // A heading written on two lines: "Loading" above "date".
  const second = lines[from];
  if (second && second.page === lines[top].page && lines[top].y - second.y < lines[top].h * 1.7 && second.cells.every((c) => !/\d/.test(c.text)) && second.cells.length < heads.length) {
    for (const c of second.cells) { const h = heads[nearest(c, heads)]; h.text += ` ${c.text}`; }
    from++;
  }
  const body = lines.slice(from).filter((l) => l.cells.map((c) => c.text).join("|") !== title);
  const full = body.filter((l) => l.cells.length >= Math.max(2, Math.ceil(heads.length / 2)) && !l.cells.some((c) => isTotal(c.text)));
  if (!full.length) return null;
  const rows = full.map((l) => ({ l, parts: heads.map(() => [] as { y: number; text: string }[]) }));
  const put = (row: (typeof rows)[number], l: Line) => l.cells.forEach((c) => row.parts[nearest(c, heads)].push({ y: l.y, text: c.text }));
  rows.forEach((r) => put(r, r.l));
  // A long name wraps onto a line of its own. It belongs to the closest full line, above or below.
  for (const l of body) {
    if (full.includes(l) || l.cells.some((c) => TOTAL.test(c.text))) continue;
    const near = rows.filter((r) => r.l.page === l.page).sort((a, b) => Math.abs(a.l.y - l.y) - Math.abs(b.l.y - l.y))[0];
    if (near && Math.abs(near.l.y - l.y) <= l.h * 1.6) put(near, l);
  }
  return { headers: heads.map((h) => h.text), rows: rows.map((r) => r.parts.map((p): Cell => p.sort((a, b) => b.y - a.y).map((x) => x.text).join(" ") || null)) };
}

function asTickets(lines: Line[], words: Dictionary): Table | null {
  const headers: string[] = [], rows: Map<string, string>[] = [];
  for (const page of new Set(lines.map((l) => l.page))) {
    const mine = lines.filter((l) => l.page === page), row = new Map<string, string>();
    const take = (label: string, value: string) => {
      const name = label.replace(/\s*:\s*$/, "").trim();
      if (!value.trim() || !words.knows(name) || row.has(name)) return false;
      row.set(name, value.trim());
      if (!headers.includes(name)) headers.push(name);
      return true;
    };
    mine.forEach((l, i) => {
      for (let k = 0; k < l.cells.length; k++) {
        const c = l.cells[k], split = /^([^:]{1,40}):\s*(.+)$/.exec(c.text);
        if (split && take(split[1], split[2])) continue;
        const next = l.cells[k + 1];
        if (next && !words.knows(next.text.replace(/\s*:\s*$/, ""))) { if (take(c.text, next.text)) k++; continue; }
        const under = mine[i + 1]?.cells.find((u) => Math.abs(u.x0 - c.x0) < l.h);
        if (under && l.y - mine[i + 1].y < l.h * 2.5 && !words.knows(under.text.replace(/\s*:\s*$/, ""))) take(c.text, under.text);
      }
    });
    if (row.size >= 2) rows.push(row);
  }
  return rows.length ? { headers, rows: rows.map((r) => headers.map((h) => r.get(h) ?? null)) } : null;
}

export const tableInLines = (lines: Line[], words: Dictionary) => asTable(lines, words) ?? asTickets(lines, words);

async function pdfLines(bytes: Uint8Array): Promise<Line[] | "broken" | "tooBig"> {
  const { getDocumentProxy } = await import("unpdf");
  let lines: Line[] = [];
  try {
    const pdf = await getDocumentProxy(new Uint8Array(bytes));
    if (pdf.numPages > MAX_PAGES) return "tooBig";
    for (let n = 1; n <= pdf.numPages; n++) {
      const { items } = await (await pdf.getPage(n)).getTextContent();
      lines = lines.concat(linesOf(items.flatMap((i) => ("str" in i ? [{ str: i.str, x: i.transform[4], y: i.transform[5], w: i.width, h: i.height || Math.abs(i.transform[3]) }] : [])), n));
    }
  } catch {
    return "broken";
  }
  return lines;
}

/** Everything written in a PDF, line by line. Empty for a scan. */
export async function wordsInPdf(bytes: Uint8Array): Promise<string> {
  const lines = await pdfLines(bytes);
  return typeof lines === "string" ? "" : lines.map((l) => l.cells.map((c) => c.text).join("  ")).join("\n");
}

export async function readPdf(bytes: Uint8Array, words: Dictionary): Promise<Table | "scan" | "broken" | "tooBig" | "noHeadings"> {
  const lines = await pdfLines(bytes);
  if (typeof lines === "string") return lines;
  if (!lines.length) return "scan";
  return tableInLines(lines, words) ?? "noHeadings";
}
