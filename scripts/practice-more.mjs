// Makes samples/practice-list.pdf (a carrier's list of loads, as a program would print it) and samples/practice-companies.xlsx.
// Everything is invented: codes begin with zeros, telephones with 000, and the mail addresses lead nowhere.
import { chromium } from "playwright-core";
import writeExcelFile from "write-excel-file/node";

const EE = (n) => String(n).padStart(8, "0"), LV = (n) => String(n).padStart(11, "0");
// The mill in Kivilinn is left out on purpose, so that there is one company to ask about.
const firms = [
  ["Näidis Paber OÜ", EE(101), "Näidise 1, 10001 Tallinn", "Mari Näide", "+372 000 0101", "paber@example.com"], ["Vana Karp OÜ (näidis)", EE(102), "Näidise 2, 50002 Tartu", "Jaan Näide", "+372 000 0102", "karp@example.com"],
  ["Näidis Kile OÜ", EE(103), "Näidise 3, 74103 Maardu", "Kati Näide", "+372 000 0103", "kile@example.com"], ["Paraugs Papīrs SIA", LV(201), "Parauga iela 1, Rīga, LV-1001", "Anna Parauga", "+371 000 0201", "papirs@example.com"],
  ["Paraugs Karton SIA", LV(202), "Parauga iela 2, Valmiera, LV-4201", "Jānis Paraugs", "+371 000 0202", "karton@example.com"], ["Näidis Tselluloos OÜ", EE(105), "Näidise 5, 20105 Narva", "Peeter Näide", "+372 000 0105", "tselluloos@example.com"],
  ["Przykład Papier Sp. z o.o.", "0000000301", "ul. Przykładowa 1, 00-001 Warszawa", "Ewa Przykład", "+48 000 000 301", "papier@example.com"], ["Pavyzdys Plastikas UAB", "000000401", "Pavyzdžio g. 1, LT-44001 Kaunas", "Rasa Pavyzdė", "+370 000 00401", "plastikas@example.com"],
  ["Paraugs Serviss SIA", LV(203), "Parauga iela 3, Rīga, LV-1003", "Ilze Parauga", "+371 000 0203", "serviss@example.com"], ["Näidis Veod OÜ", EE(106), "Näidise 6, 10006 Tallinn", "Ants Näide", "+372 000 0106", "veod@example.com"],
  ["Paraugs Transports SIA", LV(204), "Parauga iela 4, Rīga, LV-1004", "Oskars Paraugs", "+371 000 0204", "transports@example.com"],
];
const bold = (value) => ({ value, fontWeight: "bold" });
await writeExcelFile([["Company", "Registry code", "Address", "Contact person", "Phone", "E-mail"].map(bold), ...firms], { columns: [30, 16, 38, 20, 18, 28].map((width) => ({ width })) }).toFile("samples/practice-companies.xlsx");

const loads = [["01.02.2027", "7001", "Näidis Paber OÜ", "Tallinn", "Paraugs Serviss SIA", "Rīga", "Cardboard, pressed in bales", "15 01 01", "22 640"], ["02.02.2027", "7002", "Vana Karp OÜ (näidis)", "Tartu", "Näidis Tselluloos OÜ", "Narva", "Cardboard", "15 01 01", "21 380"], ["03.02.2027", "7003", "Näidis Kile OÜ", "Maardu", "Pavyzdys Plastikas UAB", "Kaunas", "LDPE film", "15 01 02", "18 920"], ["04.02.2027", "7004", "Paraugs Papīrs SIA", "Riga", "Przykład Papier Sp. z o.o.", "Warszawa", "Cardboard", "15 01 01", "23 470"], ["05.02.2027", "7005", "Paraugs Karton SIA", "Valmiera", "Paraugs Serviss SIA", "Rīga", "Cardboard", "15 01 01", "19 150"]];
const html = `<style>@page{size:A4 landscape;margin:14mm}body{font:10pt Arial}h1{font-size:16pt}table{border-collapse:collapse;width:100%}td,th{border-bottom:1px solid #999;padding:5px 7px;text-align:left;vertical-align:top}td:last-child,th:last-child{text-align:right;white-space:nowrap}</style>
<h1>Näidis Veod OÜ, loads in February 2027 (practice)</h1><p>Every company here is invented.</p>
<table><tr>${["Loading date", "Order no", "Sender", "Place of loading", "Receiver", "Place of unloading", "Goods", "Waste code", "Net weight, kg"].map((h) => `<th>${h}</th>`).join("")}</tr>${loads.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}<tr><td colspan="8">Total</td><td>105 560</td></tr></table>`;
const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage();
await page.setContent(html);
await page.pdf({ path: "samples/practice-list.pdf", preferCSSPageSize: true });
await browser.close();
console.log(`samples: ${firms.length} companies, ${loads.length} loads in a PDF`);
