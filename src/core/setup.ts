// What a company does and what it works with today. From this LADO tells what to connect first. The same questions fit a trader, a carrier, a waste station and a factory.

export const WORKS = ["trade", "carry", "collect", "process", "produce"] as const;
export type Work = (typeof WORKS)[number];
export const TOOLS = ["excel", "sheets", "sharepoint", "scales", "books", "mail", "paper", "portal"] as const;
export type Tool = (typeof TOOLS)[number];

/** Where each tool of today comes in. */
export const TOOL_HREF: Record<Tool, string> = { excel: "/give", sheets: "/give/google", sharepoint: "/give", scales: "/settings/folder", books: "/settings/folder", mail: "/give", paper: "/give", portal: "/send" };
/** Companies with scales write down the full and the empty truck. */
export const weighs = (work: string[], uses: string[]) => work.includes("collect") || work.includes("process") || uses.includes("scales");
