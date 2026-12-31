"use client";

import { useEffect, useState } from "react";
import { codeOnScreen } from "@/app/door-actions";
import { LANGS, type Lang } from "@/text";
import { CodeBoxes, rightSeen } from "./code-boxes";
import { Icon } from "./icons";

type Bad = keyof (typeof LANGS)["en"]["door"]["bad"];
const post = (path: string, body: object, lang: Lang) => fetch(`/api/auth${path}`, { method: "POST", headers: { "content-type": "application/json", "x-lado-lang": lang }, body: JSON.stringify(body) });
/** A code works for ten minutes. For so long this tab remembers where it was sent, so that a look into the mail and back does not begin anew. */
const KEEP = "lado-code", LIVES = 600_000, WAIT = 60;
const MAILBOX: Record<string, [string, string]> = { "gmail.com": ["Gmail", "https://mail.google.com/"], "googlemail.com": ["Gmail", "https://mail.google.com/"], "outlook.com": ["Outlook", "https://outlook.live.com/mail/"], "hotmail.com": ["Outlook", "https://outlook.live.com/mail/"] };

/** One address, one code. Google only when it is set up. */
export function SignIn({ lang, google, letters, failed }: { lang: Lang; google: boolean; letters: boolean; failed: boolean }) {
  const t = LANGS[lang].door, [email, setEmail] = useState(""), [sent, setSent] = useState(0), [shown, setShown] = useState<string | null>(null), [now, setNow] = useState(0);
  const [bad, setBad] = useState<Bad | null>(failed ? "google" : null), [busy, setBusy] = useState<"" | "google" | "send" | "code">(""), [wrong, setWrong] = useState(0), [right, setRight] = useState(false), [anew, setAnew] = useState(false);
  const keep = (at: number, to = email.trim()) => { try { if (at) sessionStorage.setItem(KEEP, JSON.stringify({ at, to })); else sessionStorage.removeItem(KEEP); } catch { /* a browser that keeps nothing */ } };
  useEffect(() => {
    try { const was = JSON.parse(sessionStorage.getItem(KEEP) ?? "null") as { at: number; to: string } | null; if (was && Date.now() - was.at < LIVES) { setEmail(was.to); setSent(was.at); setNow(Date.now()); } } catch { /* nothing usable */ }
  }, []);
  useEffect(() => { if (!sent) return; const tick = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(tick); }, [sent]);

  const run = async (what: "google" | "send" | "code", go: () => Promise<Bad | null>) => { setBusy(what); setBad(null); let b: Bad | null; try { b = await go(); } catch { b = "noAnswer"; } setBad(b); setBusy(""); return b; };
  const send = () => run("send", async () => {
    const res = await post("/email-otp/send-verification-otp", { email: email.trim(), type: "sign-in" }, lang);
    if (!res.ok) return res.status === 429 ? "many" : res.status === 400 ? "email" : "noAnswer";
    const at = Date.now();
    setShown(await codeOnScreen(email.trim())); setAnew(!!sent); setNow(at); setSent(at); keep(at);
    return null;
  });
  const enter = async (otp: string) => {
    const b = await run("code", async () => {
      const res = await post("/sign-in/email-otp", { email: email.trim(), otp }, lang);
      if (res.ok) { setRight(true); keep(0); await rightSeen(); location.assign("/today"); return null; }
      const said = ((await res.json().catch(() => null)) as { code?: string } | null)?.code;
      return res.status === 429 || said === "TOO_MANY_ATTEMPTS" ? "many" : said === "OTP_EXPIRED" ? "old" : "code";
    });
    if (b) setWrong((n) => n + 1);
  };
  const withGoogle = () => run("google", async () => {
    const res = await post("/sign-in/social", { provider: "google", callbackURL: "/today", errorCallbackURL: "/sign-in" }, lang);
    const url = res.ok ? ((await res.json()) as { url?: string }).url : null;
    if (!url || !url.startsWith("https://accounts.google.com/")) return "google";
    location.assign(url);
    return null;
  });

  if (sent) {
    const left = Math.max(0, WAIT - Math.floor((now - sent) / 1000)), box = shown ? undefined : MAILBOX[email.trim().toLowerCase().split("@")[1]];
    return (
      <div key="code" className="door-step">
        <h1>{shown ? t.title : t.codeTitle}</h1>
        <p className="lead">{shown ? t.here : <>{t.codeLead} <b className="inline-block max-w-full break-words">{email.trim()}</b></>}</p>
        {shown && <p className="mt-4 text-[30px] font-bold tracking-[.12em]" data-code>{shown}</p>}
        <div className="mt-8"><CodeBoxes key={sent} label={t.code} wrong={wrong} right={right} busy={busy === "code"} says={bad ? t.bad[bad] : ""} note={right ? t.right : busy === "code" ? t.checking : anew ? t.sentAgain : t.note} onFull={(c) => void enter(c)} /></div>
        {!right && <>
          {box && <p className="mt-5"><a href={box[1]} target="_blank" rel="noreferrer" className="btn btn-quiet"><Icon name="mail" size={20} />{t.mailbox(box[0])}</a></p>}
          <div className="mt-6 border-t border-line pt-4">
            {!shown && <p className="soft">{t.spam}</p>}
            <p className="flex flex-wrap gap-x-7">
              <button type="button" className="link link-tall disabled:text-soft disabled:no-underline" disabled={!!busy || left > 0} onClick={() => void send()}>{left > 0 ? t.againIn(left) : t.again}</button>
              <button type="button" className="link link-tall" disabled={!!busy} onClick={() => { setSent(0); setBad(null); setAnew(false); keep(0); }}>{t.other}</button>
            </p>
          </div>
        </>}
      </div>
    );
  }
  return (
    <div key="email" className="door-step">
      <h1>{t.head}</h1>
      <p className="lead">{google ? t.lead : t.leadCode}</p>
      {google && <><button type="button" className="btn btn-white mt-8 w-full" disabled={!!busy} data-busy={busy === "google" || undefined} onClick={() => void withGoogle()}><Google />{t.google}</button>{letters && <p className="or">{t.or}</p>}</>}
      {letters && (
        <form className={google ? "" : "mt-8"} onSubmit={(e) => { e.preventDefault(); if (/^\S+@\S+\.\S+$/.test(email.trim())) void send(); else { setBad("email"); e.currentTarget.querySelector("input")?.focus(); } }} noValidate>
          <label htmlFor="door-email" className="font-semibold">{t.email}</label>
          <input id="door-email" type="email" name="email" autoComplete="email" autoCapitalize="none" spellCheck={false} maxLength={200} placeholder={t.emailHint} value={email} onChange={(e) => { setEmail(e.target.value); setBad(null); }} className={`field field-big mt-2 ${bad === "email" ? "is-bad" : ""}`} aria-invalid={bad === "email"} aria-describedby="door-says" />
          <p id="door-says" role="alert" className="min-h-[34px] pt-1.5 font-semibold text-bad-ink">{bad ? t.bad[bad] : ""}</p>
          <button className={`btn w-full ${google ? "btn-quiet" : ""}`} disabled={!!busy} data-busy={busy === "send" || undefined}>{busy === "send" ? t.sending : t.send}</button>
        </form>
      )}
      {letters && <p className="soft mt-6">{t.fresh}</p>}
      {!letters && !google && <p className="mt-8 font-semibold" role="status">{t.closed}</p>}
      {!letters && <p role="alert" className="mt-2 min-h-[27px] font-semibold text-bad-ink">{bad ? t.bad[bad] : ""}</p>}
    </div>
  );
}

const Google = () => (
  <svg width="22" height="22" viewBox="0 0 48 48" aria-hidden="true"><path fill="#4285F4" d="M45.100 24.500c0-1.600-.1-3.100-.4-4.500H24v8.500h11.800a10.100 10.100 0 0 1-4.400 6.600v5.500h7.100c4.200-3.800 6.600-9.500 6.600-16.100z" /><path fill="#34A853" d="M24 46c5.900 0 10.900-2 14.500-5.400l-7.100-5.500c-2 1.300-4.500 2.100-7.400 2.100-5.700 0-10.500-3.900-12.300-9.100H4.400v5.700A22 22 0 0 0 24 46z" /><path fill="#FBBC05" d="M11.700 28.100a13.200 13.200 0 0 1 0-8.300v-5.700H4.400a22 22 0 0 0 0 19.700z" /><path fill="#EA4335" d="M24 10.700c3.200 0 6.100 1.100 8.400 3.300l6.300-6.300A22 22 0 0 0 4.400 14.100l7.300 5.700C13.500 14.600 18.300 10.700 24 10.700z" /></svg>
);
