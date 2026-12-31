// The columns of the main table. Every source is translated into these, and every register reads from these.

export type Kind = "date" | "text" | "country" | "code" | "kg" | "plate";

export const FIELD_KEYS = [
  "date", "ref", "sender", "fromPlace", "fromCountry", "receiver", "toPlace", "toCountry",
  "material", "wasteCode", "kg", "gross", "tare", "ticket", "carrier", "truck", "trailer",
] as const;
export type FieldKey = (typeof FIELD_KEYS)[number];

export const KIND: Record<FieldKey, Kind> = {
  date: "date", ref: "text", sender: "text", fromPlace: "text", fromCountry: "country", receiver: "text",
  toPlace: "text", toCountry: "country", material: "text", wasteCode: "code", kg: "kg", gross: "kg", tare: "kg", ticket: "text", carrier: "text",
  truck: "plate", trailer: "plate",
};

/** kg is the weight of the waste. gross and tare are the full and the empty truck on the scales. */
export type Weight = "kg" | "gross" | "tare";
export const isWeight = (f: unknown): f is Weight => f === "kg" || f === "gross" || f === "tare";

/** One row of the main table. null means nobody has told us yet; the app never fills it with a guess. */
export type LoadValues = { [K in FieldKey]: K extends Weight ? number | null : string | null };

export const emptyLoad = (): LoadValues => Object.fromEntries(FIELD_KEYS.map((k) => [k, null])) as LoadValues;
export const isField = (k: unknown): k is FieldKey => FIELD_KEYS.includes(k as FieldKey);

/** What people call each column in their own files: English, Russian, Estonian, Latvian, German, Polish. */
export const WORDS: Record<FieldKey, string[]> = {
  date: ["loading date", "date of loading", "shipment date", "pickup date", "date loaded", "date", "дата погрузки", "дата отгрузки", "дата", "laadimise kuupäev", "laadimiskuupäev", "kuupäev", "iekraušanas datums", "kraušanas datums", "datums", "ladedatum", "datum", "data załadunku", "data"],
  ref: ["pas", "pas no", "load no", "load number", "order no", "order number", "order", "cmr", "cmr no", "reference", "our reference", "your number", "ваш номер", "sinu number", "номер заказа", "номер перевозки", "номер cmr", "заказ", "tellimuse nr", "tellimuse number", "tellimus", "viitenumber", "saatelehe nr", "pasūtījuma nr", "pasūtījums", "pavadzīmes nr", "auftragsnummer", "nr zlecenia"],
  sender: ["sender", "supplier", "shipper", "consignor", "отправитель", "поставщик", "saatja", "üleandja", "tarnija", "nosūtītājs", "piegādātājs", "absender", "lieferant", "nadawca", "dostawca"],
  fromPlace: ["place of loading", "loading place", "loading address", "loading city", "loading site", "from", "место погрузки", "адрес погрузки", "откуда", "laadimiskoht", "laadimise koht", "laadimise aadress", "kust", "lähtekoht", "iekraušanas vieta", "iekraušanas adrese", "ladeort", "miejsce załadunku"],
  fromCountry: ["country of loading", "loading country", "from country", "country from", "страна погрузки", "страна отправления", "laadimisriik", "laadimise riik", "lähteriik", "iekraušanas valsts", "ladeland", "kraj załadunku"],
  receiver: ["receiver", "consignee", "recipient", "buyer", "customer", "client", "получатель", "покупатель", "клиент", "saaja", "vastuvõtja", "ostja", "klient", "saņēmējs", "pircējs", "empfänger", "kunde", "odbiorca"],
  toPlace: ["place of unloading", "unloading place", "unloading address", "unloading city", "delivery place", "delivery address", "destination", "to", "место выгрузки", "место разгрузки", "адрес выгрузки", "куда", "mahalaadimiskoht", "mahalaadimise koht", "sihtkoht", "kuhu", "izkraušanas vieta", "izkraušanas adrese", "uz", "entladeort", "miejsce rozładunku"],
  toCountry: ["country of unloading", "unloading country", "to country", "country to", "destination country", "страна выгрузки", "страна разгрузки", "страна назначения", "sihtriik", "mahalaadimisriik", "mahalaadimise riik", "izkraušanas valsts", "entladeland", "kraj rozładunku"],
  material: ["material", "grade", "goods", "product", "cargo", "description", "waste description", "материал", "груз", "товар", "сорт", "materjal", "kaup", "jäätmeliik", "materiāls", "krava", "ware", "materiał", "towar"],
  wasteCode: ["waste code", "code of waste", "ewc", "ewc code", "low code", "eu waste code", "код отходов", "код отхода", "jäätmekood", "jäätme kood", "jäätmeliigi kood", "atkritumu kods", "atkritumu klase", "abfallschlüssel", "avv", "kod odpadu", "kod odpadów"],
  kg: ["net weight", "netto weight", "netto", "net", "weight", "weight loaded", "tonnes", "tons", "вес нетто", "нетто", "вес", "масса", "netokaal", "neto", "kaal", "kogus", "neto svars", "svars", "masa", "nettogewicht", "gewicht", "waga netto", "waga"],
  gross: ["gross weight", "gross", "brutto weight", "brutto", "full weight", "full truck", "loaded truck", "вес брутто", "брутто", "вес с грузом", "полная машина", "машина с грузом", "гружёная машина", "täis auto", "brutokaal", "brutto kaal", "bruto", "täiskaal", "bruto svars", "bruttogewicht", "waga brutto"],
  tare: ["tare weight", "tare", "tara", "empty weight", "empty truck", "вес тары", "тара", "вес пустой машины", "пустая машина", "машина без груза", "tühi auto", "tühikaal", "tühimass", "taara", "taras svars", "leergewicht", "waga tary"],
  ticket: ["ticket", "ticket no", "ticket number", "weighing ticket", "weighing no", "weight ticket", "scale ticket", "weighing number", "номер взвешивания", "весовой талон", "талон", "kaalumise nr", "kaalumise number", "kaalumistõend", "kaalukaart", "kaalusedel", "kaalutõend", "svēršanas nr", "svara zīme", "wiegeschein", "wiegenummer", "nr ważenia", "kwit wagowy"],
  carrier: ["carrier", "haulier", "transport company", "transporter", "перевозчик", "vedaja", "veofirma", "pārvadātājs", "spediteur", "frachtführer", "przewoźnik"],
  truck: ["truck", "truck no", "truck number", "truck plate", "vehicle", "vehicle no", "vehicle number", "plate", "plate number", "машина", "номер машины", "тягач", "номер тягача", "госномер", "auto", "auto nr", "auto number", "veok", "veoki nr", "automašīna", "automašīnas nr", "lkw", "kennzeichen", "ciągnik", "nr rejestracyjny"],
  trailer: ["trailer", "trailer no", "trailer number", "trailer plate", "прицеп", "номер прицепа", "полуприцеп", "haagis", "haagise nr", "haagise number", "piekabe", "piekabes nr", "puspiekabe", "anhänger", "auflieger", "naczepa"],
};
