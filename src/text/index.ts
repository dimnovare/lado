import { COUNTRIES } from "@/core/places";
import { en, type Text } from "./en";
import { et } from "./et";
import { ru } from "./ru";

export const LANGS = { et, en, ru } as const;
/** As people call their own language, in the order in which the languages are offered. */
export const LANG_NAMES: [Lang, string, string][] = [["et", "Eesti", "ET"], ["en", "English", "EN"], ["ru", "Русский", "RU"]];
/** How this language writes dates and numbers. */
export const LOCALE: Record<Lang, string> = { et: "et-EE", en: "en-GB", ru: "ru-RU" };
export type Lang = keyof typeof LANGS;
export const isLang = (v: unknown): v is Lang => typeof v === "string" && v in LANGS;

/** Country names come from the browser's and the server's own language data. */
export const countryName = (code: string, lang: Lang) => new Intl.DisplayNames([lang], { type: "region" }).of(code) ?? code;
/** For the lists to choose from, in the order of the language. */
export const countryList = (lang: Lang) => COUNTRIES.map((c): [string, string] => [c, countryName(c, lang)]).sort((a, b) => a[1].localeCompare(b[1], lang));
export type { Text };
