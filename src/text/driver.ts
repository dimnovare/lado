// The page for a driver, in the languages of the drivers on these roads. Short words, nothing to learn.

const en = {
  gone: "This link does not work any more", goneText: "Ask the office for a new one.", from: "From", to: "To", truck: "Truck",
  photo: "Take a photo of the signed paper", ticket: "Take a photo of the weight ticket", corners: "All four corners in the picture, please.", again: "One more page", there: "Weight at unloading, kg", here: "Weight at loading, kg", send: "Send the weight", sending: "Sending…",
  thanks: "Thank you. The office has it.", weightIn: "The weight is in.", bad: "This is not a weight in kilograms", fail: "It did not work. Try once more.", foot: "This page shows one load only. No account and no password.",
};
export type DriverText = typeof en;
export const DRIVER: Record<"en" | "et" | "lv" | "lt" | "pl" | "ru", DriverText> = {
  en,
  et: {
    gone: "See link enam ei tööta", goneText: "Küsige kontorist uus link.", from: "Kust", to: "Kuhu", truck: "Auto",
    photo: "Pildistage allkirjastatud dokument", ticket: "Pildistage kaalukviitung", corners: "Palun nii, et kõik neli nurka on pildil.", again: "Veel üks leht", there: "Kaal mahalaadimisel, kg", here: "Kaal laadimisel, kg", send: "Saada kaal", sending: "Saadan…",
    thanks: "Aitäh. Dokument on kontoris.", weightIn: "Kaal on kirjas.", bad: "See ei ole kaal kilogrammides", fail: "Ei õnnestunud. Proovige uuesti.", foot: "See leht näitab ainult üht vedu. Kontot ega parooli pole vaja.",
  },
  lv: {
    gone: "Šī saite vairs nedarbojas", goneText: "Palūdziet birojam jaunu.", from: "No", to: "Uz", truck: "Auto",
    photo: "Nofotografējiet parakstīto dokumentu", ticket: "Nofotografējiet svēršanas kvīti", corners: "Lūdzu, lai redzami visi četri stūri.", again: "Vēl viena lapa", there: "Svars izkraujot, kg", here: "Svars iekraujot, kg", send: "Nosūtīt svaru", sending: "Sūta…",
    thanks: "Paldies. Dokuments ir birojā.", weightIn: "Svars ir saņemts.", bad: "Tas nav svars kilogramos", fail: "Neizdevās. Mēģiniet vēlreiz.", foot: "Šī lapa rāda tikai vienu kravu. Konts un parole nav vajadzīgi.",
  },
  lt: {
    gone: "Ši nuoroda nebeveikia", goneText: "Paprašykite biuro naujos.", from: "Iš", to: "Į", truck: "Automobilis",
    photo: "Nufotografuokite pasirašytą dokumentą", ticket: "Nufotografuokite svėrimo kvitą", corners: "Turi matytis visi keturi kampai.", again: "Dar vienas puslapis", there: "Svoris iškraunant, kg", here: "Svoris pakraunant, kg", send: "Siųsti svorį", sending: "Siunčiama…",
    thanks: "Ačiū. Dokumentas biure.", weightIn: "Svoris gautas.", bad: "Tai nėra svoris kilogramais", fail: "Nepavyko. Bandykite dar kartą.", foot: "Šis puslapis rodo tik vieną krovinį. Paskyros ir slaptažodžio nereikia.",
  },
  pl: {
    gone: "Ten link już nie działa", goneText: "Poproś biuro o nowy.", from: "Skąd", to: "Dokąd", truck: "Pojazd",
    photo: "Zrób zdjęcie podpisanego dokumentu", ticket: "Zrób zdjęcie kwitu wagowego", corners: "Na zdjęciu powinny być widoczne wszystkie cztery rogi.", again: "Jeszcze jedna strona", there: "Waga przy rozładunku, kg", here: "Waga przy załadunku, kg", send: "Wyślij wagę", sending: "Wysyłanie…",
    thanks: "Dziękujemy. Dokument jest w biurze.", weightIn: "Waga zapisana.", bad: "To nie jest waga w kilogramach", fail: "Nie udało się. Spróbuj jeszcze raz.", foot: "Ta strona pokazuje tylko jeden ładunek. Bez konta i hasła.",
  },
  ru: {
    gone: "Эта ссылка больше не работает", goneText: "Попросите в офисе новую.", from: "Откуда", to: "Куда", truck: "Машина",
    photo: "Сфотографировать подписанный документ", ticket: "Сфотографировать весовой талон", corners: "Чтобы были видны все четыре угла.", again: "Ещё одна страница", there: "Вес при выгрузке, кг", here: "Вес при погрузке, кг", send: "Отправить вес", sending: "Отправляю…",
    thanks: "Спасибо. Документ уже в офисе.", weightIn: "Вес записан.", bad: "Это не похоже на вес в килограммах", fail: "Не получилось. Попробуйте ещё раз.", foot: "Эта страница показывает только одну перевозку. Без регистрации и пароля.",
  },
};
export type DriverLang = keyof typeof DRIVER;
export const DRIVER_LANGS: [DriverLang, string][] = [["et", "Eesti"], ["lv", "Latviešu"], ["lt", "Lietuvių"], ["pl", "Polski"], ["ru", "Русский"], ["en", "English"]];
export const isDriverLang = (v: unknown): v is DriverLang => typeof v === "string" && Object.hasOwn(DRIVER, v);
/** The first language of the phone that is here. */
export const driverLang = (accept: string | null): DriverLang => (accept ?? "").split(",").map((l) => l.trim().slice(0, 2).toLowerCase()).find(isDriverLang) ?? "en";
