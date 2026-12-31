// What was just thrown away stays in its place in the list until somebody leaves the page.

type Id = string | number;
/** back: it was taken back, so it is shown only when the server has it again, but still in its old place. */
export type Kept<T> = { item: T; before: Id[]; back?: boolean };

/** The list as the server has it, with every thrown row where it stood: behind the last of the rows that stood before it. */
export function withThrown<T extends { id: Id }>(items: T[], kept: Kept<T>[]): T[] {
  const all = items.filter((x) => !kept.some((k) => k.item.id === x.id));
  for (const { item, before, back } of [...kept].sort((a, b) => a.before.length - b.before.length)) {
    const now = items.find((x) => x.id === item.id), stood = new Set(before);
    if (now || !back) all.splice(all.findLastIndex((x) => stood.has(x.id)) + 1, 0, now ?? item);
  }
  return all;
}
