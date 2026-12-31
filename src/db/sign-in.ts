import "server-only";
// Sign-in with Google or with a code sent to any e-mail address. LADO keeps no passwords.

import { createHash, randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { emailOTP } from "better-auth/plugins";
import { eq } from "drizzle-orm";
import { cleanEmail } from "@/core/people";
import { isLang } from "@/text";
import { db } from "./index";
import { sendCode } from "./letters";
import { letIn, within } from "./people";
import * as schema from "./schema";

export const address = () => (process.env.LADO_URL || "http://localhost:3500").replace(/\/$/, "");
/** On this computer there is nobody to send letters, so the code is shown on the screen. Online this is never true. */
export const isLocal = () => !process.env.DATABASE_URL && !process.env.VERCEL && /^http:\/\/localhost(:\d+)?$/.test(address());
/** A place where people and companies are kept. */
export const hasPeople = () => isLocal() || !!process.env.DATABASE_URL;
export const hasGoogle = () => hasPeople() && !!process.env.GOOGLE_CLIENT_ID && !!process.env.GOOGLE_CLIENT_SECRET;
export const hasLetters = () => isLocal() || (hasPeople() && !!process.env.RESEND_API_KEY);

export function secret(): string {
  if (process.env.BETTER_AUTH_SECRET) return process.env.BETTER_AUTH_SECRET;
  if (!isLocal()) throw new Error("BETTER_AUTH_SECRET is missing. Without it nobody may sign in online.");
  const file = path.join(process.env.LADO_DATA ?? path.join(process.cwd(), ".data"), "secret");
  if (!fs.existsSync(file)) { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, randomBytes(32).toString("hex"), { flag: "wx" }); }
  return fs.readFileSync(file, "utf8");
}

const kept = globalThis as unknown as { ladoAuth?: Promise<Auth>; ladoCodes?: Map<string, string> };
/** Codes shown on this computer instead of sent. */
export const localCodes = () => (kept.ladoCodes ??= new Map());

const make = async () => betterAuth({
  baseURL: address(),
  secret: secret(),
  database: drizzleAdapter(await db(), { provider: "pg", schema }),
  socialProviders: hasGoogle() ? { google: { clientId: process.env.GOOGLE_CLIENT_ID!, clientSecret: process.env.GOOGLE_CLIENT_SECRET!, prompt: "select_account" } } : {},
  account: { accountLinking: { enabled: true, trustedProviders: ["google"] } },
  session: { expiresIn: 60 * 60 * 24 * 30, updateAge: 60 * 60 * 24 },
  // Counted in the database, so that the limit holds for all servers together.
  rateLimit: { enabled: true, storage: "database", window: 60, max: 100, customRules: { "/email-otp/send-verification-otp": { window: 600, max: isLocal() ? 200 : 6 }, "/sign-in/email-otp": { window: 600, max: isLocal() ? 200 : 20 } } },
  telemetry: { enabled: false },
  // The limit above counts one visitor. This one counts one address, so that many visitors together cannot fill a mailbox with codes or go on guessing.
  hooks: { before: createAuthMiddleware(async (ctx) => {
    const email = ctx.path === "/email-otp/send-verification-otp" ? cleanEmail(ctx.body?.email) : null;
    if (email && !(await within(await db(), `code ${createHash("sha256").update(email).digest("base64url")}`, isLocal() ? 200 : 10, 3_600_000))) throw new APIError("TOO_MANY_REQUESTS");
  }) },
  // Every time somebody signs in, companies that asked for this address in the meantime open.
  databaseHooks: { session: { create: { after: async (s) => { const base = await db(), [who] = await base.select().from(schema.user).where(eq(schema.user.id, s.userId)); if (who) await letIn(base, who); } } } },
  plugins: [emailOTP({
    otpLength: 6, expiresIn: 600, allowedAttempts: 5, storeOTP: "hashed",
    async sendVerificationOTP({ email, otp, type }, ctx) {
      if (type !== "sign-in") return;
      if (isLocal()) { localCodes().set(email.toLowerCase(), otp); return; }
      const said = ctx?.headers?.get("x-lado-lang");
      await sendCode(email, otp, isLang(said) ? said : "en");
    },
  })],
});
type Auth = Awaited<ReturnType<typeof make>>;
export const auth = () => (kept.ladoAuth ??= make());
