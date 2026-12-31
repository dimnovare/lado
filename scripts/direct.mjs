// The address for changing tables and for copies. Neon gives one address for many short questions and one for long work; the second is the first without "-pooler", so one setting is enough.
/** @type {(env?: Record<string, string | undefined>) => string | undefined} */
export const direct = (env = process.env) => strict(env.DATABASE_URL_UNPOOLED || env.DATABASE_URL?.replace(/-pooler(?=\.[^/@]*neon\.tech)/, ""));

// Neon's address says "require". Today the database library reads it as the full check of the server's certificate, its next big version will read it as no check. So the full check is asked for by name.
/** @type {<T extends string | undefined>(url: T) => T} */
export const strict = (url) => /** @type {any} */ (url?.replace(/([?&]sslmode=)(prefer|require|verify-ca)(?=&|$)/, "$1verify-full"));
