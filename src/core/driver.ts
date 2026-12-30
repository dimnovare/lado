// The link a driver gets: it opens one load and nothing else, needs no account and stops working by itself.

import { createHmac, timingSafeEqual } from "node:crypto";

const DAYS = 45, DAY = 86_400_000;
const sign = (secret: string, body: string) => createHmac("sha256", `${secret} driver`).update(body).digest("base64url").slice(0, 27);
/** Load, company, which link of the load it is and the last day, in as few signs as possible, because it goes into a text message. */
export function driverToken(secret: string, companyId: number, loadId: number, no = 0, now = Date.now()): string {
  const body = [companyId, loadId, no, Math.floor(now / DAY) + DAYS].map((n) => n.toString(36)).join("-");
  return `${body}.${sign(secret, body)}`;
}
export function readToken(secret: string, token: string, now = Date.now()): { companyId: number; loadId: number; no: number } | null {
  const m = /^(([0-9a-z]{1,9})-([0-9a-z]{1,9})-([0-9a-z]{1,4})-([0-9a-z]{1,6}))\.([\w-]{27})$/.exec(token);
  if (!m) return null;
  const right = Buffer.from(sign(secret, m[1])), said = Buffer.from(m[6]);
  if (right.length !== said.length || !timingSafeEqual(right, said) || parseInt(m[5], 36) < Math.floor(now / DAY)) return null;
  return { companyId: parseInt(m[2], 36), loadId: parseInt(m[3], 36), no: parseInt(m[4], 36) };
}
