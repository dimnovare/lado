// The address for changing tables and for copies. Neon gives one address for many short questions and one for long work; the second is the first without "-pooler", so one setting is enough.
/** @type {(env?: Record<string, string | undefined>) => string | undefined} */
export const direct = (env = process.env) => env.DATABASE_URL_UNPOOLED || env.DATABASE_URL?.replace(/-pooler(?=\.[^/@]*neon\.tech)/, "");
