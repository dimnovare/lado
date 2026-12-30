"use server";

import { isLocal, localCodes } from "@/db/sign-in";

/** On this computer only: the code that would be in the letter. Online this always gives null. */
export async function codeOnScreen(email: string): Promise<string | null> {
  return isLocal() && typeof email === "string" ? (localCodes().get(email.toLowerCase()) ?? null) : null;
}
