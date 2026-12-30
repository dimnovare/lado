// Makes samples/practice-note.jpg, a "photo" of a transport note, and samples/practice-note.json, what stands on it.
// It belongs to load 5103 of the practice table, and two digits of the weight are the other way round there: the kind of mistake people make when they type.
import fs from "node:fs";
import { chromium } from "playwright-core";

const cell = (n, name, value, span = 6, tall = "") => `<div class="c ${tall}" style="grid-column:span ${span}"><i>${n}</i><small>${name}</small><p>${value}</p></div>`;
const hand = (t, more = "") => `<span class="h" ${more}>${t}</span>`;
const html = `<meta charset="utf-8"><style>
body{margin:0;width:1500px;height:1230px;background:linear-gradient(120deg,#8d8478,#a59c8f 60%,#8a8176);display:grid;place-items:center;font:21px Arial;color:#23262e}
.p{width:1290px;background:#fbfaf5;padding:46px 50px 60px;transform:rotate(-1.300deg);box-shadow:0 14px 50px #0007;position:relative}
.p::after{content:"";position:absolute;inset:0;background:linear-gradient(200deg,#0000 40%,#00000014 90%)}
h1{font-size:32px;margin:0 0 4px}.g{display:grid;grid-template-columns:repeat(12,1fr);border:2px solid #333;margin-top:18px}
.c{border:1px solid #555;padding:9px 13px 11px;min-height:104px;position:relative}.c small{font-size:16px;color:#555;padding-left:30px}.c i{position:absolute;left:12px;top:8px;font:700 17px Arial}.c p{margin:7px 0 0;font-size:24px;line-height:1.35}.t{min-height:170px}
.h{font-family:"Segoe Script","Ink Free",cursive;color:#1c3c9c;font-size:32px;display:inline-block}</style>
<div class="p"><h1>CMR, International consignment note</h1>PRACTICE PAPER. Every company here is invented.
<div style="position:absolute;right:52px;top:44px;font:700 34px Arial">No 5103</div>
<div class="g">
${cell(1, "Sender", "Näidis Kile OÜ<br>Näidise 3, 74103 Maardu, EE")}${cell(6, "Carrier", "Näidis Veod OÜ<br>Näidise 6, 10006 Tallinn, EE")}
${cell(2, "Consignee", "Pavyzdys Plastikas UAB<br>Pavyzdžio g. 1, LT-44001 Kaunas, LT")}${cell("", "Truck / trailer", hand("087 RSN / 554 KLM"))}
${cell(3, "Taking over the goods, place and date", "Maardu, EE, 05.01.2027")}${cell(4, "Delivery of the goods", "Kaunas, LT")}
${cell(13, "Nature of the goods", "LDPE film, pressed in bales<br>Waste code 15 01 02", 7, "t")}${cell(14, "Weight on the scales, kg", `Full ${hand("33 480")}<br>Empty ${hand("15 020")}<br>Net ${hand("18 460", 'style="text-decoration:underline"')}`, 5, "t")}
${cell(9, "Documents", "Annex VII, weighing ticket W-0117", 12)}
${cell(22, "Signature of the sender", hand("M. Näide"), 4, "t")}${cell(23, "Signature of the carrier", hand("A. Näide", 'style="transform:rotate(-4deg)"'), 4, "t")}${cell(24, "Goods received", hand("06.01.2027") + "<br>" + hand("R. Pavyzdė", 'style="transform:rotate(-3deg)"'), 4, "t")}
</div></div>`;
const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage({ viewport: { width: 1500, height: 1230 } });
await page.setContent(html.replace("height:1230px", "height:1500px"));
await page.screenshot({ path: "samples/practice-note.jpg", type: "jpeg", quality: 78 });
await browser.close();
const v = (value, quote, sure = true) => ({ value, quote, sure });
fs.writeFileSync("samples/practice-note.json", JSON.stringify({ by: "example", values: {
  date: v("2027-01-05", "05.01.2027"), ref: v("5103", "No 5103"), sender: v("Näidis Kile OÜ", "Näidis Kile OÜ"), fromPlace: v("Maardu", "Maardu, EE"), fromCountry: v("EE", "EE"), receiver: v("Pavyzdys Plastikas UAB", "Pavyzdys Plastikas UAB"), toPlace: v("Kaunas", "Kaunas, LT"), toCountry: v("LT", "LT"),
  material: v("LDPE film", "LDPE film, pressed in bales"), wasteCode: v("150102", "15 01 02"), kg: v("18460", "Net 18 460"), gross: v("33480", "Full 33 480"), tare: v("15020", "Empty 15 020"), ticket: v("W-0117", "weighing ticket W-0117"), carrier: v("Näidis Veod OÜ", "Näidis Veod OÜ"), truck: v("087 RSN", "087 RSN"), trailer: v("554 KLM", "554 KLM"),
} }, null, 1));
console.log("samples: a practice note and what stands on it");
