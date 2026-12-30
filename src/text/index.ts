import { COUNTRIES } from "@/core/places";
import { en, type Text } from "./en";
import { ru } from "./ru";

export const LANGS = { en, ru } as const;
export type Lang = keyof typeof LANGS;
export const isLang = (v: unknown): v is Lang => typeof v === "string" && v in LANGS;

/** Country names come from the browser's and the server's own language data. */
export const countryName = (code: string, lang: Lang) => new Intl.DisplayNames([lang], { type: "region" }).of(code) ?? code;
/** For the lists to choose from, in the order of the language. */
export const countryList = (lang: Lang) => COUNTRIES.map((c): [string, string] => [c, countryName(c, lang)]).sort((a, b) => a[1].localeCompare(b[1], lang));
export type { Text };
