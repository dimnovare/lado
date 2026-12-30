// Numbers of the invoices a company writes. Without a word from the company: the year and a running number.
// A company that had another program goes on from its last number, in the same shape.

export const LAST_NO = /^[\p{L}\d][\p{L}\d \-/._]{0,28}$/u;
export const goodLast = (v: string) => LAST_NO.test(v) && /\d{1,9}$/.test(v);

/** What stands before the running number, how long that number is and where it goes on. A year inside follows the calendar, and then the running number starts again. */
export function shape(last: string | null, year: string): { head: string; size: number; from: number } {
  if (!last) return { head: year, size: 4, from: 0 };
  const y = /^(\D*)(20\d\d)(\D+(?=\d)|(?=\d{3}))(\d{1,9})$/u.exec(last);
  if (y && Math.abs(Number(y[2]) - Number(year)) <= 5) return { head: `${y[1]}${year}${y[3]}`, size: y[4].length, from: y[2] === year ? Number(y[4]) : 0 };
  const m = /^(.*?)(\d{1,9})$/u.exec(last)!;
  return { head: m[1], size: m[2].length, from: Number(m[2]) };
}
export function nextNumber(last: string | null, year: string, have: Iterable<string | null>): string {
  const { head, size, from } = shape(last, year), used = new Set(have);
  let n = from;
  for (const v of used) if (v?.startsWith(head) && /^\d{1,9}$/.test(v.slice(head.length)) && v.length >= head.length + size) n = Math.max(n, Number(v.slice(head.length)));
  do n++; while (used.has(head + String(n).padStart(size, "0")));
  return head + String(n).padStart(size, "0");
}
