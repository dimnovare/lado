// Who may do what in a company. Four kinds of people are enough for a small company; everything else is asked by "may".

export const ROLES = ["owner", "office", "books", "look"] as const;
export type Role = (typeof ROLES)[number];
export const isRole = (r: unknown): r is Role => ROLES.includes(r as Role);

/** loads: change loads, papers, deals, stock. approve: say yes to an invoice. money: invoices, bank, books. company: people, keys, parts, registers. */
export type May = "loads" | "approve" | "money" | "company";
const CAN: Record<Role, May[]> = { owner: ["loads", "approve", "money", "company"], office: ["loads", "approve"], books: ["loads", "approve", "money"], look: [] };
export const can = (role: Role, may: May) => CAN[role].includes(may);

export const cleanEmail = (v: unknown): string | null => {
  const s = String(v ?? "").trim().toLowerCase();
  return s.length <= 200 && /^[^\s@<>"',;:]+@[^\s@<>"',;:]+\.[a-z]{2,}$/.test(s) ? s : null;
};
/** Anyone can have an address there, so it says nothing about the company. First the services that have one address in every country, then the others. */
const EVERYWHERE = /^(gmail|googlemail|outlook|hotmail|live|msn|yahoo|ymail|rocketmail|icloud|aol|gmx|proton|protonmail|tutanota|tuta|zoho|zohomail|yandex|fastmail|hushmail|mailbox|posteo|mailfence|startmail|runbox|disroot|cock|yopmail|mailinator|guerrillamail|10minutemail|temp-mail|tempmail|trashmail|sharklasers|maildrop|dispostable|getnada|moakt)\.[a-z.]+$/;
const PUBLIC = new Set("me.com mac.com pm.me mail.com email.com usa.com post.com europe.com ya.ru mail.ru bk.ru inbox.ru list.ru internet.ru rambler.ru lenta.ru autorambler.ru myrambler.ru ro.ru hotbox.ru pochta.ru nm.ru ukr.net i.ua meta.ua bigmir.net tut.by inbox.lv inbox.eu inbox.lt inbox.ee mail.lv one.lv apollo.lv e-apollo.lv tvnet.lv delfi.lv latnet.lv balticom.lv tet.lv mail.ee hot.ee online.ee suhtlus.ee neti.ee delfi.ee solo.ee uninet.ee starman.ee elion.ee telia.ee zone.ee takas.lt one.lt mail.lt delfi.lt zebra.lt web.de t-online.de freenet.de arcor.de mail.de email.de online.de 1und1.de vodafone.de wp.pl o2.pl interia.pl interia.eu onet.pl onet.eu op.pl poczta.fm poczta.onet.pl vp.pl tlen.pl gazeta.pl buziaczek.pl go2.pl seznam.cz email.cz post.cz centrum.cz atlas.cz volny.cz centrum.sk azet.sk zoznam.sk freemail.hu citromail.hu abv.bg mail.bg luukku.com suomi24.fi kolumbus.fi elisanet.fi elisa.fi saunalahti.fi welho.com pp.inet.fi sci.fi telia.com spray.se bredband.net comhem.se tele2.se passagen.se online.no broadpark.no getmail.no jubii.dk ofir.dk mail.dk stofanet.dk tdcadsl.dk orange.fr wanadoo.fr free.fr laposte.net sfr.fr neuf.fr libero.it virgilio.it tiscali.it alice.it tin.it hotmail.it ziggo.nl kpnmail.nl planet.nl hetnet.nl xs4all.nl home.nl telenet.be skynet.be proximus.be scarlet.be bluewin.ch sunrise.ch aon.at chello.at telefonica.net terra.es sapo.pt btinternet.com btopenworld.com sky.com talktalk.net virginmedia.com ntlworld.com blueyonder.co.uk comcast.net verizon.net att.net sbcglobal.net bellsouth.net cox.net charter.net earthlink.net juno.com qq.com 163.com 126.com sina.com naver.com daum.net hanmail.net rediffmail.com hey.com duck.com passmail.net simplelogin.com anonaddy.com addy.io relay.firefox.com privaterelay.appleid.com".split(" "));
/** The company part of an address, or null when it belongs to a mail service for everybody. */
export function ownDomain(email: string): string | null {
  const d = email.split("@")[1]?.toLowerCase() ?? "";
  return d && !PUBLIC.has(d) && !EVERYWHERE.test(d) ? d : null;
}

/** What a company can switch on. Registers and papers are always there. What is off is not in the menu and asks nothing. */
export const PARTS = ["trucks", "deals", "invoices", "books", "stock"] as const;
export type Part = (typeof PARTS)[number];
export const isPart = (p: unknown): p is Part => PARTS.includes(p as Part);
