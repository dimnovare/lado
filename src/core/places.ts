// Countries as people write them, and towns well known enough to tell the country from the name.
// Any other town is asked about once and then remembered for that company.

export const plain = (s: string) =>
  s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/ł/g, "l").replace(/[^\p{L}\p{N}]+/gu, " ").trim();

const EU = new Set("AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE".split(" "));
export const inEu = (c: string | null) => !!c && EU.has(c);

/** Offered first in the lists, because most loads go between these. */
export const COUNTRIES = ["EE", "LV", "LT", "PL", "FI", "SE", "DE", "NL", "BE", "DK", "NO", "CZ", "SK", "AT", "FR", "IT", "ES", "HU", "RO", "BG", "GB", "UA", "TR", "IN"] as const;

const NAMES: Record<string, string> = {
  EE: "estonia eesti эстония igaunija estland est", LV: "latvia lati latvija латвия lettland lva lotwa", LT: "lithuania leedu lietuva литва litauen ltu litwa",
  PL: "poland poola polija polska польша polen pol", FI: "finland soome somija suomi финляндия finnland fin", SE: "sweden rootsi zviedrija sverige швеция schweden swe",
  DE: "germany saksamaa vacija deutschland германия niemcy deu ger", NL: "netherlands holland holland madalmaad niderlande нидерланды голландия nld",
  BE: "belgium belgia belgija бельгия belgien", DK: "denmark taani danija danmark дания", NO: "norway norra norvegija norge норвегия", CZ: "czechia tsehhi cehija чехия",
  SK: "slovakia slovakkia slovakija словакия", AT: "austria austrija osterreich австрия", FR: "france prantsusmaa francija франция", IT: "italy itaalia italija италия",
  ES: "spain hispaania spanija испания", HU: "hungary ungari ungarija венгрия", RO: "romania rumeenia rumanija румыния", BG: "bulgaria bulgaaria bulgarija болгария",
  GB: "uk united kingdom suurbritannia lielbritanija великобритания gbr", UA: "ukraine ukraina украина", TR: "turkey turkiye turgi turcija турция", IN: "india indija индия",
};
const BY_NAME = new Map<string, string>();
for (const [code, names] of Object.entries(NAMES)) {
  BY_NAME.set(code.toLowerCase(), code);
  BY_NAME.set(plain(names), code);
  for (const n of names.split(" ")) if (n.length > 2 && n !== "united" && n !== "kingdom") BY_NAME.set(plain(n), code);
}
// The full names as LADO itself writes them, and as neighbours do.
for (const lang of ["en", "et", "ru", "lv", "lt", "pl", "de", "fi", "sv"]) { const name = new Intl.DisplayNames([lang], { type: "region" }); for (const c of COUNTRIES) BY_NAME.set(plain(name.of(c) ?? c), c); }
BY_NAME.set("united kingdom", "GB");
BY_NAME.set("the netherlands", "NL");

export const countryOf = (text: string): string | null => BY_NAME.get(plain(text)) ?? null;

const TOWNS: Record<string, string> = {
  EE: "tallinn tallin tln tll таллинн таллин tartu тарту narva нарва parnu пярну johvi йыхви sillamae силламяэ maardu маарду rakvere раквере viljandi вильянди paide kohtla paldiski keila valga voru haapsalu tapa",
  LV: "riga rix rīga рига liepaja лиепая daugavpils даугавпилс ventspils вентспилс valmiera валмиера jelgava елгава rezekne резекне olaine cesis salaspils jurmala",
  LT: "vilnius вильнюс kaunas каунас klaipeda клайпеда siauliai шяуляй panevezys паневежис alytus grigiskes",
  PL: "warsaw warszawa варшава gdansk гданьск krakow краков lodz poznan познань wroclaw вроцлав szczecin kwidzyn ostroleka", FI: "helsinki хельсинки tampere turku турку kotka hamina",
  SE: "stockholm стокгольм goteborg gothenburg malmo norrkoping", DE: "hamburg гамбург berlin берлин bremen",
};
const BY_TOWN = new Map<string, string>();
for (const [code, towns] of Object.entries(TOWNS)) for (const t of towns.split(" ")) BY_TOWN.set(plain(t), code);

/** The registers want the name of the town, not the short form a dispatcher writes. */
const SHORT: Record<string, string> = { tln: "Tallinn", tll: "Tallinn", rix: "Rīga" };
export const placeName = (text: string) => SHORT[plain(text)] ?? text;

/** "Riga", "Rīga, Ganību dambis 5" and "LV-1005 Riga" all say Latvia. Two different answers in one text mean we do not know. */
export function countryOfPlace(text: string | null): string | null {
  if (!text) return null;
  const whole = BY_TOWN.get(plain(text)) ?? countryOf(text);
  if (whole) return whole;
  const found = new Set(plain(text).split(" ").map((w) => BY_TOWN.get(w) ?? (w.length > 3 ? BY_NAME.get(w) : undefined)).filter(Boolean));
  return found.size === 1 ? ([...found][0] as string) : null;
}
