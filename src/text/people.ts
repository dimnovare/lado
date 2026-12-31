import type { Part, Role } from "@/core/people";

/** Menu, sign-in, people, parts of LADO. */
export const peopleEn = {
  menu: { today: "Today", loads: "Loads", deals: "Deals", money: "Money", stock: "Stock", send: "Registers", give: "Give data", more: "Menu", set: "Settings" },
  account: { open: "Company and account", companies: "Your companies", people: "People", out: "Sign out", another: "One more company", site: "Front page", practice: "Practice version on this computer.", trial: "Trial version. Please use practice data only, no real companies or invoices yet.", terms: "Terms and data" },
  door: {
    title: "Sign in", head: "Welcome to LADO", lead: "There is no password. You sign in with Google or with a code from your e-mail.", leadCode: "There is no password. You get a code by e-mail.", google: "Continue with Google", or: "or", email: "Your e-mail", emailHint: "name@company.ee", send: "Send me a code", sending: "Sending…",
    codeTitle: "Look into your e-mail", codeLead: "We sent a code of 6 digits to", code: "The code from the letter", checking: "One moment…", right: "You are in", note: "It works for 10 minutes.", other: "Use another address", again: "Send a new code", againIn: (n: number) => `New code in ${n} s`, sentAgain: "A new code is on its way.", spam: "No letter? Look among the unwanted mail too.", mailbox: (name: string) => `Open ${name}`,
    side: { title: "Write a load down once. Every register gets its copy.", points: ["Tables, photos and papers, in any form", "Asks only about what is missing", "Nothing is sent without you"] },
    here: "LADO runs on this computer only and sends no letters, so the code stands here:",
    bad: { email: "This does not look like an e-mail address.", code: "The code is not right. Look at the newest letter.", old: "The code is too old. Ask for a new one.", many: "Too many tries. Wait ten minutes.", noAnswer: "LADO did not answer. Try again in a minute.", google: "Google did not let you in. Try again or use a code." },
    fresh: "New here? Sign in the same way. LADO then asks for your company.", closed: "Signing in is not open yet. Come back soon.",
  },
  letter: { subject: (code: string) => `${code} is your LADO code`, short: "Write it on the page where you asked for it.", title: "Your code for LADO", lead: "Write it on the page where you asked for it.", time: "The code works for 10 minutes and only once.", other: "You did not ask for it? Then do nothing: without this code nobody gets in. Do not give it to anybody." },
  welcome: {
    title: "Which company do you work for?", more: "One more company", lead: (e: string) => `You are signed in as ${e}.`, make: "Make a company", makeLead: "You run it and can let others in.", name: "Company name", country: "Country", go: "Make the company",
    wait: "Your company is in LADO already?", waitLead: "Ask the person who runs it to add your address under Settings, People. Then open this page again.", check: "Look again",
    try: "Only want to look around?", tryLead: "LADO makes a practice company with invented loads. Only you see it.", tryGo: "Open a practice company", practiceName: "Practice OÜ",
  },
  people: {
    title: "People", lead: "Everyone signs in with their own e-mail. You decide what each person may do.", add: "Let somebody in", email: "E-mail", role: "What may this person do?", go: "Let in", you: "you", asked: "Has not signed in yet", take: "Take back", remove: "Remove", removeSure: "Remove from the company", no: "No",
    roles: { owner: ["Runs the company", "Everything, and lets people in"], office: ["Office", "Loads, papers, deals, stock. Says yes to invoices"], books: ["Bookkeeper", "Invoices, bank and books. Loads too"], look: ["Only looks", "Sees the loads, changes nothing"] } satisfies Record<Role, [string, string]>,
    done: { in: "This person is in.", waits: "The address may come in. The person opens LADO and signs in with it.", there: "This person is here already.", bad: "This does not look like an e-mail address.", last: "Somebody has to run the company. First give this role to another person." },
    domain: "Colleagues come in by themselves", domainLead: (d: string) => `Anyone who proves an address at ${d} comes in without being asked. Useful in a bigger office. Leave it off when former colleagues may still have an address.`, domainNone: "This works only when you sign in with a company address. Yours belongs to a mail service for everybody.", domainOff: "Off, I let in each person", tell: "LADO does not send a letter. Tell the person to open:",
  },
  parts: {
    title: "What do you want LADO to do?", lead: "Switch on only what you need. What is off is not in the menu and asks nothing.", always: "Always there", on: "On", off: "Off", instead: "Instead of",
    fixed: { registers: ["Registers", "Finds out which register needs a load and gets the data ready", "typing the same load again"], papers: ["Papers", "Signed notes, Annex VII and CMR", "Excel forms and a folder"] },
    list: { trucks: ["Trucks", "Who drives what and what is late", "a list in Excel or SharePoint"], deals: ["Deals", "Price, amount and approval, with their loads", "a CRM"], invoices: ["Invoices", "Reads them, checks them against the loads, asks for a yes", "an invoice program and comparing by eye"], books: ["Books", "Bank, entries and VAT for the bookkeeper", "a bookkeeping program, or a part of it"], stock: ["Stock", "What lies in the yard, against the permit", "remains kept by hand"] } satisfies Record<Part, [string, string, string]>,
    needs: "Books needs invoices, so they are on too.",
  },
  noRight: { title: "You may look here, but not change this", lead: "These people can do it or give you the right:" },
};
export type PeopleText = typeof peopleEn;

export const peopleRu: PeopleText = {
  menu: { today: "Сегодня", loads: "Перевозки", deals: "Сделки", money: "Деньги", stock: "Склад", send: "Реестры", give: "Дать данные", more: "Меню", set: "Настройки" },
  account: { open: "Компания и вход", companies: "Ваши компании", people: "Люди", out: "Выйти", another: "Ещё одна компания", site: "Главная страница", practice: "Учебная версия на этом компьютере.", trial: "Пробная версия. Пока вводите только учебные данные, без настоящих компаний и счетов.", terms: "Условия и данные" },
  door: {
    title: "Вход", head: "Добро пожаловать в LADO", lead: "Пароля нет. Войти можно через Google или по коду из письма.", leadCode: "Пароля нет. Код придёт на почту.", google: "Войти через Google", or: "или", email: "Ваша почта", emailHint: "name@company.ee", send: "Прислать код", sending: "Отправляем…",
    codeTitle: "Проверьте почту", codeLead: "Мы отправили код из 6 цифр на", code: "Код из письма", checking: "Секунду…", right: "Вход выполнен", note: "Он действует 10 минут.", other: "Другой адрес", again: "Прислать новый код", againIn: (n) => `Новый код через ${n} с`, sentAgain: "Новый код уже в пути.", spam: "Письма нет? Загляните и в папку «Спам».", mailbox: (name) => `Открыть ${name}`,
    side: { title: "Запишите перевозку один раз. Копию получит каждый реестр.", points: ["Таблицы, фото и документы в любом виде", "Вопросы только о том, чего не хватает", "Без вас ничего не отправляется"] },
    here: "LADO работает только на этом компьютере и писем не отправляет, поэтому код показан здесь:",
    bad: { email: "Это не похоже на адрес почты.", code: "Код не подходит. Посмотрите самое новое письмо.", old: "Код устарел. Запросите новый.", many: "Слишком много попыток. Подождите десять минут.", noAnswer: "LADO не ответил. Попробуйте через минуту.", google: "Google не впустил. Попробуйте ещё раз или войдите по коду." },
    fresh: "Вы здесь впервые? Входите так же. Потом LADO спросит про вашу компанию.", closed: "Вход пока не открыт. Загляните немного позже.",
  },
  letter: { subject: (code) => `${code}: ваш код для входа в LADO`, short: "Введите его на странице, где вы его запросили.", title: "Ваш код для LADO", lead: "Введите его на странице, где вы его запросили.", time: "Код действует 10 минут и только один раз.", other: "Вы его не запрашивали? Тогда ничего делать не нужно: без этого кода никто не войдёт. Никому его не сообщайте." },
  welcome: {
    title: "В какой компании вы работаете?", more: "Ещё одна компания", lead: (e) => `Вы вошли как ${e}.`, make: "Создать компанию", makeLead: "Вы управляете ею и можете впускать других.", name: "Название компании", country: "Страна", go: "Создать компанию",
    wait: "Ваша компания уже в LADO?", waitLead: "Попросите того, кто ею управляет, добавить ваш адрес: Настройки, Люди. Потом откройте эту страницу снова.", check: "Проверить снова",
    try: "Хотите только посмотреть?", tryLead: "LADO создаст учебную компанию с выдуманными перевозками. Её видите только вы.", tryGo: "Открыть учебную компанию", practiceName: "Practice OÜ",
  },
  people: {
    title: "Люди", lead: "Каждый входит со своей почтой. Вы решаете, что кому можно.", add: "Впустить человека", email: "Почта", role: "Что можно этому человеку?", go: "Впустить", you: "вы", asked: "Ещё не было входа", take: "Отозвать", remove: "Убрать", removeSure: "Убрать из компании", no: "Нет",
    roles: { owner: ["Управляет компанией", "Всё, и впускает людей"], office: ["Офис", "Перевозки, документы, сделки, склад. Подтверждает счета"], books: ["Бухгалтер", "Счета, банк и учёт. Перевозки тоже"], look: ["Только смотрит", "Видит перевозки, ничего не меняет"] },
    done: { in: "Человек добавлен.", waits: "Этот адрес впустят. Человеку нужно открыть LADO и войти с этой почтой.", there: "Этот человек уже здесь.", bad: "Это не похоже на адрес почты.", last: "Кто-то должен управлять компанией. Сначала дайте эту роль другому человеку." },
    domain: "Коллеги входят сами", domainLead: (d) => `Любой, кто подтвердит адрес на ${d}, войдёт без приглашения. Удобно в большом офисе. Не включайте, если у бывших коллег ещё есть адреса.`, domainNone: "Это работает, только если вы вошли с адресом компании. Ваш адрес принадлежит общей почтовой службе.", domainOff: "Выключено, каждого впускаю я", tell: "LADO не отправляет письмо. Скажите человеку открыть:",
  },
  parts: {
    title: "Что должен делать LADO?", lead: "Включайте только нужное. Чего нет в работе, того нет и в меню, и вопросов оно не задаёт.", always: "Есть всегда", on: "Включено", off: "Выключено", instead: "Вместо",
    fixed: { registers: ["Реестры", "Находит, какому реестру нужна перевозка, и готовит данные", "повторного ввода одной перевозки"], papers: ["Документы", "Подписанные накладные, Annex VII и CMR", "форм в Excel и папки"] },
    list: { trucks: ["Машины", "Кто что везёт и что опаздывает", "списка в Excel или SharePoint"], deals: ["Сделки", "Цена, количество и согласование вместе с перевозками", "CRM"], invoices: ["Счета", "Читает, сверяет с перевозками и просит подтвердить", "программы для счетов и сверки глазами"], books: ["Учёт", "Банк, проводки и НДС для бухгалтера", "бухгалтерской программы или её части"], stock: ["Склад", "Что лежит на площадке и сколько разрешено", "остатков, которые ведут вручную"] },
    needs: "Для учёта нужны счета, поэтому они тоже включены.",
  },
  noRight: { title: "Здесь можно смотреть, но не менять", lead: "Эти люди могут сделать это сами или дать вам право:" },
};
