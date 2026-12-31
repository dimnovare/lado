// Finding by a few typed letters. A person may write Рига for Rīga, or forget to switch the keyboard; both find the same load.

import { plain } from "./places";

const SOUND: Record<string, string> = { а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ж: "z", з: "z", и: "i", к: "k", л: "l", м: "m", н: "n", о: "o", п: "p", р: "r", с: "s", т: "t", у: "u", ф: "f", х: "h", ц: "c", ч: "c", ш: "s", щ: "s", ъ: "", ы: "y", ь: "", э: "e", ю: "ju", я: "ja" };
const RU = "йцукенгшщзхъфывапролджэячсмитьбю", EN = "qwertyuiop[]asdfghjkl;'zxcvbnm,.";
const swap = (s: string, from: string, to: string) => [...s].map((c) => { const i = from.indexOf(c); return i < 0 ? c : to[i]; }).join("");
export const sounds = (s: string) => [...plain(s)].map((c) => SOUND[c] ?? c).join("");

/** The ways the typed words may have been meant: as typed, by their sound, and on the other keyboard. */
export function ways(typed: string): string[][] {
  const low = typed.toLowerCase().slice(0, 100), all = [plain(low)];
  if (/[а-яё]/.test(low)) all.push(sounds(low), plain(swap(low, RU, EN)));
  else if (/[a-z]/.test(low)) all.push(plain(swap(low, EN, RU)));
  return [...new Set(all.filter(Boolean))].map((s) => s.split(" "));
}
/** 0 when not all the words are there. The beginning of a word counts more than its middle. */
export function weigh(hay: string, meant: string[][]): number {
  const h = ` ${hay}`; let best = 0;
  for (const words of meant) { let sum = 0; for (const w of words) { const one = h.includes(` ${w}`) ? 2 : h.includes(w) ? 1 : 0; if (!one) { sum = 0; break; } sum += one; } best = Math.max(best, sum / words.length); }
  return best;
}
/** Says of a text whether the typed words are in it. Nothing typed: everything fits. */
export const finds = (typed: string) => { const meant = ways(typed); return (...parts: unknown[]) => !meant.length || weigh(hayOf(...parts), meant) > 0; };
/** Of what was found before, only what fits the words as they are typed now. How many there are in all is not known until the answer comes. */
export function stillFits<G extends { hits: { title: string; line: string }[]; all: string | null }>(groups: G[], typed: string): G[] {
  const fits = finds(typed);
  return groups.map((g) => ({ ...g, all: null, hits: g.hits.filter((h) => fits(h.title, h.line)) })).filter((g) => g.hits.length);
}
export const hayOf = (...parts: unknown[]) => { const text = parts.filter((p) => p !== null && p !== undefined && p !== "").join(" "), p = plain(text); return /[а-яё]/i.test(text) ? `${p} ${sounds(text)}` : p; };

/** How many letters have to be changed, up to a limit. */
export function apart(a: string, b: string, most: number): number {
  if (Math.abs(a.length - b.length) > most) return most + 1;
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let k = 1; k <= b.length; k++) next[k] = Math.min(row[k] + 1, next[k - 1] + 1, row[k - 1] + (a[i - 1] === b[k - 1] ? 0 : 1));
    if (Math.min(...next) > most) return most + 1;
    row = next;
  }
  return row[b.length];
}
/** Nothing was found: the nearest words that are really there, or null. names: what stands in LADO, as people write it. */
export function nearest(typed: string, names: Iterable<string>): string | null {
  const real = new Map<string, { word: string; n: number }>();
  for (const name of names) for (const word of name.split(/[\s,.;:()"«»/]+/)) { const p = sounds(word); if (p.length < 3 || /^\d+$/.test(p)) continue; const was = real.get(p); if (was) was.n++; else real.set(p, { word, n: 1 }); }
  let changed = false;
  const said = plain(typed).split(" ").filter(Boolean).map((w) => {
    const s = sounds(w), hit = [...real.keys()].some((r) => r.startsWith(s));
    if (hit || s.length < 3) return w;
    const most = s.length < 5 ? 1 : 2; let best: { word: string; n: number; d: number } | null = null;
    for (const [p, r] of real) { const d = Math.min(apart(s, p, most), p.length > s.length ? apart(s, p.slice(0, s.length), most) : most + 1); if (d <= most && (!best || d < best.d || (d === best.d && r.n > best.n))) best = { ...r, d }; }
    if (!best) return null;
    changed = true;
    return best.word;
  });
  return changed && said.every((w) => w !== null) ? said.join(" ") : null;
}
/** Which pieces of a text were meant, for showing them in bold. */
export function marks(text: string, typed: string): { text: string; on: boolean }[] {
  // Letter by letter, because an accent makes one letter of two and must not move what stands behind it.
  const letters = [...text.normalize("NFC")], flat = letters.map((c) => plain(c).slice(0, 1) || " "), line = flat.join(""), on = letters.map(() => false);
  for (const words of ways(typed)) for (const w of words) for (let at = line.indexOf(w); at >= 0; at = line.indexOf(w, at + 1)) if (at === 0 || line[at - 1] === " " || w.length > 2) on.fill(true, at, at + w.length);
  const out: { text: string; on: boolean }[] = [];
  letters.forEach((c, i) => { const last = out.at(-1); if (last && last.on === on[i]) last.text += c; else out.push({ text: c, on: on[i] }); });
  return out;
}

/** A page asked for a paper and wants to come back to it. Nothing else is taken from the address. */
export const isWayBack = (v: unknown): string | null => (typeof v === "string" && /^\/paper\/\d{1,9}(\?from=check)?$/.test(v) ? v : null);
