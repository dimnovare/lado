import type { PeopleText } from "./people";

export const peopleEt: PeopleText = {
  menu: { today: "Täna", loads: "Veod", deals: "Tehingud", money: "Raha", stock: "Ladu", send: "Registrid", give: "Anna andmed", more: "Menüü", set: "Seaded" },
  account: { open: "Ettevõte ja konto", companies: "Sinu ettevõtted", people: "Inimesed", out: "Logi välja", another: "Veel üks ettevõte", site: "Avaleht", practice: "Harjutusversioon selles arvutis.", trial: "Prooviversioon. Palun kasuta ainult harjutusandmeid, mitte veel päris ettevõtteid ega arveid.", terms: "Tingimused ja andmed" },
  door: {
    title: "Logi sisse", head: "Tere tulemast LADOsse", lead: "Parooli ei ole. Sisse saad Google’iga või e-kirjas saadetud koodiga.", leadCode: "Parooli ei ole. Koodi saad e-kirjaga.", google: "Jätka Google’iga", or: "või", email: "Sinu e-post", emailHint: "nimi@ettevote.ee", send: "Saada mulle kood", sending: "Saadan…",
    codeTitle: "Vaata oma e-posti", codeLead: "Saatsime 6-kohalise koodi aadressile", code: "Kood kirjast", checking: "Üks hetk…", right: "Oled sees", note: "See kehtib 10 minutit.", other: "Kasuta teist aadressi", again: "Saada uus kood", againIn: (n) => `Uus kood ${n} s pärast`, sentAgain: "Uus kood on teel.", spam: "Kirja pole? Vaata ka rämpsposti.", mailbox: (name) => `Ava ${name}`,
    side: { title: "Kirjuta vedu üles üks kord. Iga register saab oma koopia.", points: ["Tabelid, fotod ja dokumendid, mis tahes kujul", "Küsib ainult seda, mis on puudu", "Ilma sinuta ei saadeta midagi"] },
    here: "LADO töötab ainult selles arvutis ega saada kirju, nii et kood on siin:",
    bad: { email: "See ei näe välja nagu e-posti aadress.", code: "Kood ei ole õige. Vaata kõige uuemat kirja.", old: "Kood on liiga vana. Küsi uus.", many: "Liiga palju katseid. Oota kümme minutit.", noAnswer: "LADO ei vastanud. Proovi minuti pärast uuesti.", google: "Google ei lasknud sisse. Proovi uuesti või kasuta koodi." },
    fresh: "Oled siin esimest korda? Logi sisse samamoodi. Seejärel küsib LADO sinu ettevõtet.", closed: "Sisselogimine ei ole veel avatud. Tule varsti tagasi.",
  },
  letter: { subject: (code) => `${code} on sinu LADO kood`, short: "Kirjuta see lehele, kus sa koodi küsisid.", title: "Sinu LADO kood", lead: "Kirjuta see lehele, kus sa koodi küsisid.", time: "Kood kehtib 10 minutit ja ainult ühe korra.", other: "Sa ei küsinud koodi? Siis ära tee midagi: ilma selle koodita ei pääse keegi sisse. Ära anna seda kellelegi." },
  welcome: {
    title: "Millises ettevõttes sa töötad?", more: "Veel üks ettevõte", lead: (e) => `Oled sisse logitud aadressiga ${e}.`, make: "Loo ettevõte", makeLead: "Sina juhid seda ja saad teisi sisse lasta.", name: "Ettevõtte nimi", country: "Riik", go: "Loo ettevõte",
    wait: "Kas sinu ettevõte on juba LADOs?", waitLead: "Palu inimesel, kes seda juhib, lisada sinu aadress: Seaded, Inimesed. Siis ava see leht uuesti.", check: "Vaata uuesti",
    try: "Tahad ainult ringi vaadata?", tryLead: "LADO teeb harjutusettevõtte väljamõeldud vedudega. Seda näed ainult sina.", tryGo: "Ava harjutusettevõte", practiceName: "Harjutus OÜ",
  },
  people: {
    title: "Inimesed", lead: "Igaüks logib sisse oma e-postiga. Sina otsustad, mida keegi teha tohib.", add: "Lase keegi sisse", email: "E-post", role: "Mida see inimene teha tohib?", go: "Lase sisse", you: "sina", asked: "Pole veel sisse loginud", take: "Võta tagasi", remove: "Eemalda", removeSure: "Eemalda ettevõttest", no: "Ei",
    roles: { owner: ["Juhib ettevõtet", "Kõik, ka inimeste sisselaskmine"], office: ["Kontor", "Veod, dokumendid, tehingud, ladu. Kinnitab arveid"], books: ["Raamatupidaja", "Arved, pank ja raamatupidamine. Ka veod"], look: ["Ainult vaatab", "Näeb vedusid, midagi ei muuda"] },
    done: { in: "See inimene on sees.", waits: "Aadress tohib sisse tulla. Inimene avab LADO ja logib sellega sisse.", there: "See inimene on juba siin.", bad: "See ei näe välja nagu e-posti aadress.", last: "Keegi peab ettevõtet juhtima. Anna see roll enne teisele inimesele." },
    domain: "Kolleegid pääsevad ise sisse", domainLead: (d) => `Igaüks, kes tõestab, et tal on ${d} aadress, pääseb sisse küsimata. Suuremas kontoris on see mugav. Jäta välja, kui endistel kolleegidel võib aadress alles olla.`, domainNone: "See töötab ainult siis, kui logid sisse ettevõtte aadressiga. Sinu aadress on kõigile avatud postiteenusest.", domainOff: "Väljas, lasen inimesi sisse ükshaaval", tell: "LADO ise kirja ei saada. Ütle inimesele, et ta avaks:",
  },
  parts: {
    title: "Mida LADO sinu eest tegema peab?", lead: "Lülita sisse ainult see, mida vajad. Väljalülitatut menüüs ei ole ja selle kohta ei küsita.", always: "Alati olemas", on: "Sees", off: "Väljas", instead: "Selle asemel:",
    fixed: { registers: ["Registrid", "Selgitab välja, milline register vedu vajab, ja paneb andmed valmis", "sama veo korduv sisestamine"], papers: ["Dokumendid", "Allkirjastatud veokirjad, VII lisa ja CMR", "Exceli vormid ja kaust"] },
    list: { trucks: ["Autod", "Kes mida veab ja mis hilineb", "loend Excelis või SharePointis"], deals: ["Tehingud", "Hind, kogus ja kinnitus koos vedudega", "kliendihaldusprogramm"], invoices: ["Arved", "Loeb, võrdleb vedudega ja küsib kinnitust", "arveprogramm ja silmaga võrdlemine"], books: ["Raamatupidamine", "Pank, kanded ja käibemaks raamatupidajale", "raamatupidamisprogramm või osa sellest"], stock: ["Ladu", "Mis on platsil ja kui palju luba lubab", "käsitsi peetav laoseis"] },
    needs: "Raamatupidamine vajab arveid, seega on ka need sees.",
  },
  noRight: { title: "Siin tohid vaadata, aga mitte muuta", lead: "Need inimesed saavad seda teha või sulle õiguse anda:" },
};
