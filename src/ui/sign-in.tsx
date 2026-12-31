"use client";

import { useRef, useState } from "react";
import { codeOnScreen } from "@/app/door-actions";
import { LANGS, type Lang } from "@/text";

type Bad = keyof (typeof LANGS)["en"]["door"]["bad"];
const post = (path: string, body: object) => fetch(`/api/auth${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

/** One address, one code. Google only when it is set up. */
export function SignIn({ lang, google, letters, failed }: { lang: Lang; google: boolean; letters: boolean; failed: boolean }) {
  const t = LANGS[lang].door, [email, setEmail] = useState(""), [sent, setSent] = useState(false), [shown, setShown] = useState<string | null>(null);
  const [bad, setBad] = useState<Bad | null>(failed ? "google" : null), [busy, setBusy] = useState(false), code = useRef<HTMLInputElement>(null), tried = useRef("");
  const run = async (go: () => Promise<Bad | null>) => { setBusy(true); setBad(null); let b: Bad | null; try { b = await go(); } catch { b = "noAnswer"; } setBad(b); setBusy(false); return b; };
  const send = () => run(async () => {
    const res = await post("/email-otp/send-verification-otp", { email: email.trim(), type: "sign-in" });
    if (!res.ok) return res.status === 429 ? "many" : res.status === 400 ? "email" : "noAnswer";
    setShown(await codeOnScreen(email.trim())); setSent(true); tried.current = "";
    setTimeout(() => code.current?.focus(), 50);
    return null;
  });
  const enter = (otp: string) => run(async () => {
    tried.current = otp;
    const res = await post("/sign-in/email-otp", { email: email.trim(), otp });
    if (res.ok) { location.assign("/today"); return null; }
    const said = ((await res.json().catch(() => null)) as { code?: string } | null)?.code;
    return res.status === 429 || said === "TOO_MANY_ATTEMPTS" ? "many" : said === "OTP_EXPIRED" ? "old" : "code";
  });
  const withGoogle = () => run(async () => {
    const res = await post("/sign-in/social", { provider: "google", callbackURL: "/today", errorCallbackURL: "/sign-in" });
    const url = res.ok ? ((await res.json()) as { url?: string }).url : null;
    if (!url || !url.startsWith("https://accounts.google.com/")) return "google";
    location.assign(url);
    return null;
  });
  const says = <p role="alert" className="mt-2 min-h-[27px] font-semibold text-bad-ink">{bad ? t.bad[bad] : ""}</p>;

  if (sent) return (
    <form onSubmit={(e) => { e.preventDefault(); void enter(code.current!.value.replace(/\D/g, "")); }}>
      <h1>{shown ? t.title : t.codeTitle}</h1>
      <p className="lead">{shown ? t.here : t.codeLead(email.trim())}</p>
      {shown && <p className="mt-4 rounded-[4px] border border-rule bg-sheet px-5 py-3 text-[34px] font-bold tracking-[.12em]" data-code>{shown}</p>}
      <label className="mt-6 block"><span className="font-semibold">{t.code}</span>
        <input ref={code} name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]*" maxLength={7} className={`field mt-1.5 text-[26px] tracking-[.12em] ${bad ? "is-bad" : ""}`} aria-invalid={!!bad}
          onChange={(e) => { const v = e.target.value.replace(/\D/g, ""); setBad(null); if (v.length === 6 && !busy && tried.current !== v) void enter(v); }} />
      </label>
      {says}
      <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-3"><button className="btn" disabled={busy}>{t.enter}</button><button type="button" className="link link-tall" disabled={busy} onClick={() => void send()}>{t.again}</button><button type="button" className="link link-tall" onClick={() => { setSent(false); setBad(null); }}>{t.other}</button></div>
    </form>
  );
  return (
    <>
      <h1>{t.title}</h1>
      <p className="lead">{google ? t.lead : t.leadCode}</p>
      {google && <><button type="button" className="btn btn-quiet mt-7 w-full" disabled={busy} onClick={() => void withGoogle()}><Google />{t.google}</button><p className="or">{t.or}</p></>}
      {letters && (
        <form className={google ? "" : "mt-7"} onSubmit={(e) => { e.preventDefault(); if (/^\S+@\S+\.\S+$/.test(email.trim())) void send(); else setBad("email"); }} noValidate>
          <label className="block"><span className="font-semibold">{t.email}</span><input type="email" name="email" autoComplete="email" autoCapitalize="none" spellCheck={false} maxLength={200} value={email} onChange={(e) => { setEmail(e.target.value); setBad(null); }} className={`field mt-1.5 ${bad === "email" ? "is-bad" : ""}`} aria-invalid={bad === "email"} /></label>
          {says}
          <button className="btn mt-3 w-full" disabled={busy}>{busy ? t.sending : t.send}</button>
        </form>
      )}
      {!letters && !google && <p className="mt-7 font-semibold" role="status">{t.closed}</p>}
      {!letters && says}
    </>
  );
}

const Google = () => (
  <svg width="22" height="22" viewBox="0 0 48 48" aria-hidden="true"><path fill="#4285F4" d="M45.100 24.500c0-1.600-.1-3.100-.4-4.500H24v8.500h11.800a10.100 10.100 0 0 1-4.400 6.600v5.500h7.100c4.200-3.800 6.600-9.500 6.600-16.100z" /><path fill="#34A853" d="M24 46c5.900 0 10.900-2 14.500-5.400l-7.100-5.500c-2 1.300-4.500 2.100-7.400 2.100-5.700 0-10.500-3.900-12.300-9.100H4.400v5.700A22 22 0 0 0 24 46z" /><path fill="#FBBC05" d="M11.700 28.100a13.200 13.200 0 0 1 0-8.300v-5.700H4.400a22 22 0 0 0 0 19.700z" /><path fill="#EA4335" d="M24 10.700c3.200 0 6.100 1.100 8.400 3.300l6.300-6.300A22 22 0 0 0 4.400 14.100l7.300 5.700C13.500 14.600 18.300 10.700 24 10.700z" /></svg>
);
