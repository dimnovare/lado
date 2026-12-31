# LADO

One main table for waste loads. Data comes in in any form, a person answers what is missing, and every register reads from the same row: PISTRIK, KOTKAS, APUS, DIWASS, PAKIS. The same loads then feed trucks and deals, the yard, invoices, the bank file and the books.

    npm install
    npm run dev              # http://localhost:3500, only on this computer
    npm test                 # rules, cleaning, matching, database
    npm run build && node test/click-through.mjs   # walks through the app like a person, EN and RU (SAYS=et: Estonian); name parts to run only them: person exchange papers russian russian-papers work trucks doors russian-work russian-money

| Where | What |
| --- | --- |
| `src/core` | The rules, without screens or database: fields, reading files, matching columns, cleaning values, which register needs what, open questions and suggestions |
| `src/db` | Tables and everything done with them. Every function takes the company and touches only its rows |
| `src/app`, `src/ui` | The screens |
| `src/text` | English, Estonian and Russian. A missing text does not compile, and a test finds what was left in English |
| `src/app/api/v1`, `src/app/live` | The doors for other programs: give loads, take loads, write back a register number, and the live table for Excel. `/api/v1/openapi.json` describes them |
| `src/app/globals.css`, `src/app/parts.css` | The look: Carbon copy |
| `drizzle` | Changes to the tables, run at start. After editing `src/db/schema.ts`: `npm run tables` |
| `samples` | Invented loads (Excel, PDF) and companies. Made by `npm run practice-file` and `node scripts/practice-more.mjs` |

**Ways in:** Excel, CSV, PDF with real text, photos and scans, saved e-mails with their attachments (.eml, .msg), many files at once, pasted cells, a Google Sheets link, by hand, a folder that a small helper watches (scales, a scanner, an export of an accounting program), another program with a key, an assistant program (MCP).
**Ways out:** values to copy for each register, an Excel file per register, the yearly PAKIS file, the whole table for Excel, a live table, Annex VII and CMR filled in from the load, another program or an assistant with a key.

**Papers.** A photo or scan is kept with its load. Someone types what is on it, or the reading service does (off until there is a key, see below). LADO never replaces a value in the table by itself: when paper and table differ, a person chooses.

**Own rules** (Settings, Own rules): "when the material is Cardboard, the waste code is 15 01 01". They fill in empty places only.

**The reading service** sends a paper to OpenAI and gets the values back. To switch it on, make a file `.env.local` with the line `OPENAI_API_KEY=...`, restart LADO and allow it in Settings, per company. The key never goes into git (`.env*` is ignored). `OPENAI_BASE_URL=https://eu.api.openai.com/v1` keeps the reading in the EU when the project behind the key is set to Europe.

**The folder helper** is `helper/lado-folder.ps1`, for Windows. It sends new files from one folder and never changes or deletes them. The steps are in Settings, A folder LADO watches.

**Assistant programs (MCP):** `/api/mcp` with a key from Settings, Keys. A "look" key gives 5 tools, a "help" key 9. An assistant can fill in empty places and add loads. It cannot replace or delete anything.

The local database lives in `.data` and is not in git. Delete the folder to start empty.

**Sign-in.** With Google or with a code sent to any e-mail address, no passwords. The person who makes a company runs it and lets others in by e-mail (Settings, People). A company can also open its door for its own mail domain; public mail domains are refused there. Rights: runs the company, office, bookkeeper, only looks. On this computer the code is shown on the screen, online never.

**Parts** (Settings, Parts): registers are always in; trucks and deals, stock, invoices and bank, books are switched on when wanted. Prices of the parts live in one file, `src/core/plans.ts`.

**Weights that differ** (Settings, Own rules): kilograms and percent of the load, the larger counts; one company can have its own. The same limit is used for invoice lines and for what the receiver weighed. Loads above it stand on top of the trucks page until somebody leaves the difference so.

**Saving.** What is already in LADO saves itself when somebody leaves the place, and only that place (`src/ui/self-save.tsx`). Making something new and deciding something keep one button; what was typed for something new waits in the browser for seven days (`src/ui/draft.tsx`). A change that would undo a yes to a deal asks first. What is needed now and then stands behind three dots (`src/ui/more.tsx`), with the dangerous thing last. The bar and the list of changes offer "Put back", and the list says who changed what. Papers and incoming invoices that are thrown away wait thirty days in the bin (`src/db/bin.ts`). Our own invoices are never deleted, only credited; their numbers go on from the last number of the old program (Money, Our details).

**Money.** LADO makes the payment file, a person signs it in the bank. Books: entries and a draft of the VAT return of Estonia and Latvia. An accountant has to check the rules with real months before the first real return. No payroll, no fixed assets, no annual report. E-invoice files were not checked with the official validator.

**Online:** https://lado.diipsolutions.eu, a trial with practice data only until `OPEN_FOR_REAL` in `src/core/plans.ts` is true. `vercel.json` keeps it in Frankfurt. `npm run build` brings the hosted database up to date. Needed settings:

| Name | What |
| --- | --- |
| `LADO_URL` | the public address, `https://lado.diipsolutions.eu` |
| `DATABASE_URL` | hosted Postgres in Frankfurt. The address for table changes follows from it for Neon; another host may need `DATABASE_URL_UNPOOLED` too |
| `BETTER_AUTH_SECRET` | a long random word; without it nobody can sign in online |
| `RESEND_API_KEY`, `LADO_MAIL_FROM` | sends the sign-in codes; the address they come from |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | the Google button; without them it is not shown |
| `OPENAI_API_KEY`, `OPENAI_BASE_URL=https://eu.api.openai.com/v1` | reading of photos and scans |
| `LADO_MAIL` | where "Ask for a price" goes |
| `LADO_ALARM_TO` | who gets a letter when LADO itself has a fault: once a day for each kind, five kinds a day at most. The table `faults` counts them all, without anything a person typed |
| `LADO_READS_A_DAY` | how many papers a day the reading service may read for all companies together, 1000 if not set. One company has 20 a day (`companies.reads_a_day`), raised by hand for a company that pays |

Give these settings to the live version only. A preview build leaves the tables alone, but with `DATABASE_URL` it would still show live data. LADO gets keys of its own, never ones shared with another project.

**Watching:** `/api/health` for a watcher that asks every few minutes; it does not wake the database, which costs money while awake. `/api/health?db=1` asks the database too, a few times a day.

**A copy of everything:** `node scripts/backup.mjs save lado.backup` writes one locked file, `load` fills an empty database from it and compares every table. `LADO_BACKUP_KEY` (20 characters or more) opens it: without the key the copy is lost, so keep the key apart from the copies. Tried on Postgres 17 here, not yet on the hosted database, and nothing runs it by itself yet.

**Tried on a real Postgres 17 on this computer:** all tests, and the app as it runs online (two companies that must not see each other, codes by letter, people who only look). To repeat it, with an empty Postgres and a finished build:

```
LADO_TEST_PG=postgres://postgres:PASSWORD@127.0.0.1:5499/postgres npx vitest run
LADO_TEST_PG=postgres://postgres:PASSWORD@127.0.0.1:5499/postgres node test/hosted.mjs
```

**Not tried yet:** the reading service with a real key, Google sign-in, sending of letters, the hosted database itself. The tests use stand-ins for them.


All rights reserved. The code may be read here; using or copying it needs a written permission.
