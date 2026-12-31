// The way through LADO: which pages stand inside another one, where "back" leads, and what comes before and after.

/** Pages inside another page show the path to them. The others are in the menu or in a row of tabs. */
export const isInner = (path: string) => /^\/(load|paper|check|give\/|deals\/|settings\/(in|out|reader|folder|programs\/help)|money\/(\d|new|out\/new))/.test(path) && !/^\/(loads|papers)/.test(path);

/** What can be leafed through, by the first word of its address: one load, paper, deal or invoice. */
export type Leaf = "load" | "paper" | "deals" | "money";
export const leafOf = (path: string) => (/^\/(load|paper|deals|money)\/(\d+)$/.exec(path)?.slice(1) ?? null) as [Leaf, string] | null;

/** The one before and the one after in the list somebody came from. A list of one leads nowhere. */
export function around(list: string | null, id: string) {
  const all = list?.split(",") ?? [], i = all.indexOf(id);
  return i < 0 || all.length < 2 ? null : { n: i + 1, of: all.length, before: all[i - 1] ?? null, after: all[i + 1] ?? null };
}

/** What a list holds, told only when the page shows a part of it. */
export const idsOf = (list: { id: number }[], shown: number) => (list.length > shown ? list.map((x) => x.id).join(",") : undefined);

const OURS = /^\/(today|loads?|trucks|papers?|bin|check|deals|money|stock|send|give|settings|more)(\/|$)/;
/** How many steps back in the browser the page lies that somebody came from: past the same page, its own papers, an empty form and a look into the settings. 0: nowhere to go back to. */
export function stepsBack(paths: string[], here: string) {
  for (let n = 1; n <= paths.length; n++) {
    const was = paths[paths.length - n];
    if (!OURS.test(was)) return 0;
    if (was === here || was.startsWith(`${here}/`) || was.endsWith("/new") || (was.startsWith("/settings") && !here.startsWith("/settings"))) continue;
    return n;
  }
  return 0;
}
