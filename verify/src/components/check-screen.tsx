"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Loader2, MessageSquare, Phone, TriangleAlert, X } from "lucide-react";
import { BrandBar } from "./brand-bar";
import { ProductPhoto } from "./product-photo";
import { SUPPORT_PHONE, SUPPORT_TEL } from "@/lib/brand";
import { digitsOnly, formatDateTime, groupDigits, isTzMobile, MAX_CODE_LENGTH, MAX_PLACE, REGIONS } from "@/lib/format";
import { TONE, WEB_COPY, type CheckOutcome, type Lang, type Tone } from "@/lib/messages";

export interface UnitInfo { token: string; serial: string; name: string; size: string | null; image: string | null }

const T = {
  sw: {
    title: "Hakiki bidhaa yako", lead: (n: number) => `Kwangua sehemu ya fedha kwenye lebo, kisha andika namba ${n} zilizojificha.`,
    code: "Namba ya siri", phone: "Namba ya simu", phoneHint: "Tutakutumia majibu kwa SMS. Si lazima.",
    where: "Umenunua wapi?", optional: "Si lazima", region: "Chagua mkoa", place: "Jina la duka au mtaa, mfano Kariakoo",
    submit: "Hakiki", busy: "Tunahakiki", again: "Hakiki bidhaa nyingine", retry: "Jaribu tena", call: "Piga simu",
    sms: "Majibu yametumwa kwa SMS", serial: "Lebo", first: "Ilihakikiwa mara ya kwanza", times: "Imehakikiwa mara",
    expired: "Muda wa matumizi wa bidhaa hii umepita.",
    errCode: (n: number) => `Andika tarakimu zote ${n}.`, errPhone: "Angalia namba ya simu, mfano 0712 345 678.",
    errNet: "Imeshindikana. Angalia mtandao kisha ujaribu tena.",
  },
  en: {
    title: "Check your product", lead: (n: number) => `Scratch the silver strip on the label, then enter the ${n} hidden digits.`,
    code: "Secret code", phone: "Phone number", phoneHint: "We will text you the answer. Optional.",
    where: "Where did you buy it?", optional: "Optional", region: "Choose a region", place: "Shop or street, for example Kariakoo",
    submit: "Check", busy: "Checking", again: "Check another product", retry: "Try again", call: "Call",
    sms: "We sent the answer by SMS", serial: "Label", first: "First checked", times: "Times checked",
    expired: "This product is past its expiry date.",
    errCode: (n: number) => `Enter all ${n} digits.`, errPhone: "Check the phone number, for example 0712 345 678.",
    errNet: "That did not work. Check your connection and try again.",
  },
} as const;

const TONES: Record<Tone, { band: string; Icon: typeof Check }> = {
  good: { band: "bg-good text-white", Icon: Check },
  warn: { band: "bg-gold text-ink", Icon: TriangleAlert },
  bad: { band: "bg-bad text-white", Icon: X },
};

export function CheckScreen({ unit, codeLength, fakeToken }: { unit: UnitInfo | null; codeLength: number; fakeToken?: string }) {
  const [lang, setLang] = useState<Lang>("sw");
  const [code, setCode] = useState("");
  const [phone, setPhone] = useState("");
  const [region, setRegion] = useState("");
  const [place, setPlace] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<"errCode" | "errPhone" | "errNet" | null>(null);
  const [outcome, setOutcome] = useState<(CheckOutcome & { smsSent?: boolean }) | null>(
    fakeToken ? { result: "UNKNOWN_LABEL" } : null);
  const codeRef = useRef<HTMLInputElement>(null);
  const phoneRef = useRef<HTMLInputElement>(null);
  const t = T[lang];

  const token = unit?.token ?? fakeToken;
  useEffect(() => {
    if (!token) return;
    void fetch("/api/scan", {
      method: "POST", keepalive: true, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token }),
    }).catch(() => {});
  }, [token]);

  useEffect(() => { document.documentElement.lang = lang; }, [lang]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (code.length < codeLength) { setError("errCode"); codeRef.current?.focus(); return; }
    if (phone.trim() && !isTzMobile(phone)) { setError("errPhone"); phoneRef.current?.focus(); return; }
    setError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, token: unit?.token ?? null, phone: phone.trim() || null, region: region || null, place: place.trim() || null }),
      });
      if (!res.ok) throw new Error(String(res.status));
      setOutcome(await res.json());
      window.scrollTo({ top: 0 });
    } catch {
      setError("errNet");
    } finally {
      setBusy(false);
    }
  }

  const toggle = (
    <div className="flex rounded-lg bg-raised p-1 text-[13px]" role="group" aria-label="Lugha / Language">
      {(["sw", "en"] as const).map((l) => (
        <button key={l} type="button" onClick={() => setLang(l)} aria-pressed={lang === l}
          className={`h-8 rounded-md px-3 transition-colors ${lang === l ? "bg-white font-medium shadow-[0_1px_2px_rgb(0_0_0/0.08)]" : "text-soft"}`}>
          {l === "sw" ? "Kiswahili" : "English"}
        </button>
      ))}
    </div>
  );

  if (outcome) {
    const tone = TONE[outcome.result];
    const { band, Icon } = TONES[tone];
    const copy = WEB_COPY[outcome.result][lang];
    const product = outcome.product ?? (outcome.result === "UNKNOWN_LABEL" ? undefined : unit?.name);
    const image = outcome.image ?? (outcome.result === "UNKNOWN_LABEL" ? undefined : unit?.image);
    const retry = outcome.result === "WRONG_CODE" || outcome.result === "UNKNOWN_CODE" || outcome.result === "TOO_MANY";
    const facts = [
      outcome.serial && [t.serial, outcome.serial],
      tone !== "good" && outcome.first_checked_at && [t.first, formatDateTime(outcome.first_checked_at)],
      tone !== "good" && outcome.check_number && [t.times, String(outcome.check_number)],
    ].filter(Boolean) as [string, string][];

    return (
      <main className="mx-auto max-w-md px-5 pb-12">
        <BrandBar>{toggle}</BrandBar>
        <section className={`rise mt-2 rounded-2xl px-6 pb-7 pt-8 ${band}`} role="status" data-result={outcome.result}>
          <Icon size={44} strokeWidth={2.25} aria-hidden />
          <h1 className="mt-5 text-[32px] font-semibold leading-[1.1] tracking-[-0.01em]">{copy.title}</h1>
          <p className="mt-3 text-[17px] leading-[1.5]">{copy.body}</p>
        </section>

        {product && (
          <div className="mt-6 flex items-center gap-4">
            <ProductPhoto src={image} alt={product} size={160} className="size-20 rounded-xl" />
            <div className="min-w-0">
              <p className="font-medium leading-snug">{product}</p>
              {(outcome.size ?? unit?.size) && <p className="mt-0.5 text-[15px] text-soft">{outcome.size ?? unit?.size}</p>}
            </div>
          </div>
        )}
        {facts.length > 0 && (
          <dl className="mt-5 divide-y divide-line border-y border-line text-[15px]">
            {facts.map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4 py-3">
                <dt className="text-soft">{k}</dt><dd className="num text-right font-medium">{v}</dd>
              </div>
            ))}
          </dl>
        )}
        {outcome.expired && <p className="mt-4 rounded-xl bg-warn-wash px-4 py-3 text-[15px] text-warn-ink">{t.expired}</p>}
        {outcome.smsSent && (
          <p className="mt-4 flex items-center gap-2 text-[15px] text-soft">
            <MessageSquare size={18} strokeWidth={1.5} aria-hidden /> {t.sms}
          </p>
        )}

        <div className="mt-7 space-y-3">
          {tone !== "good" && !retry && (
            <a href={`tel:${SUPPORT_TEL}`} className="num flex h-14 items-center justify-center gap-2.5 rounded-xl bg-ink font-medium text-white hover:bg-black">
              <Phone size={18} strokeWidth={1.75} aria-hidden /> {t.call} {SUPPORT_PHONE}
            </a>
          )}
          {fakeToken ? null : retry ? (
            <>
              <button type="button" onClick={() => setOutcome(null)} className="h-14 w-full rounded-xl bg-gold font-medium hover:bg-gold-press">{t.retry}</button>
              <a href={`tel:${SUPPORT_TEL}`} className="num flex h-14 items-center justify-center gap-2.5 rounded-xl border border-line font-medium hover:bg-raised">
                <Phone size={18} strokeWidth={1.75} aria-hidden /> {t.call} {SUPPORT_PHONE}
              </a>
            </>
          ) : (
            // A full page load on purpose: it clears the label that was scanned.
            // eslint-disable-next-line @next/next/no-html-link-for-pages
            <a href="/" className="flex h-14 items-center justify-center rounded-xl border border-line font-medium hover:bg-raised">{t.again}</a>
          )}
        </div>
      </main>
    );
  }

  const field = "h-14 w-full rounded-xl border border-black/20 bg-white px-4 text-[17px] placeholder:text-black/35 focus:border-ink focus:outline-none focus:ring-1 focus:ring-ink";

  return (
    <main className="mx-auto max-w-md px-5 pb-12">
      <BrandBar>{toggle}</BrandBar>

      {unit ? (
        <div className="mt-2 flex items-center gap-5">
          <ProductPhoto src={unit.image} alt={unit.name} size={256} className="size-32 rounded-2xl" priority />
          <div className="min-w-0">
            <h1 className="text-xl font-semibold leading-snug">{unit.name}</h1>
            {unit.size && <p className="mt-1 text-[15px] text-soft">{unit.size}</p>}
            <p className="num mt-1 text-[15px] text-mute">{unit.serial}</p>
          </div>
        </div>
      ) : (
        <h1 className="mt-8 text-[32px] font-semibold leading-tight tracking-[-0.01em]">{t.title}</h1>
      )}

      <p className={`${unit ? "mt-6" : "mt-3"} text-[17px] leading-[1.5] text-soft`}>{t.lead(codeLength)}</p>

      <form onSubmit={submit} noValidate className="mt-6">
        <div className="flex items-baseline justify-between">
          <label htmlFor="code" className="text-[15px] font-medium">{t.code}</label>
          <span className="num text-[13px] text-mute" aria-hidden>{code.length}/{codeLength}</span>
        </div>
        <div className="scratch mt-2 rounded-xl p-2">
          <input id="code" ref={codeRef} value={groupDigits(code)} inputMode="numeric" autoComplete="off" autoFocus={!!unit}
            onChange={(e) => { setCode(digitsOnly(e.target.value).slice(0, unit ? codeLength : MAX_CODE_LENGTH)); setError(null); }}
            placeholder={groupDigits("0".repeat(codeLength))} aria-invalid={error === "errCode"}
            className="num h-14 w-full rounded-lg bg-white text-center text-[26px] font-semibold tracking-[0.06em] placeholder:font-normal placeholder:text-black/20 focus:outline-none focus:ring-2 focus:ring-ink" />
        </div>

        <label htmlFor="phone" className="mt-6 block text-[15px] font-medium">{t.phone}</label>
        <input id="phone" ref={phoneRef} value={phone} type="tel" inputMode="tel" autoComplete="tel" maxLength={18}
          onChange={(e) => { setPhone(e.target.value); setError(null); }} placeholder="0712 345 678"
          aria-describedby="phone-hint" aria-invalid={error === "errPhone"} className={`num mt-2 ${field}`} />
        <p id="phone-hint" className="mt-2 text-[14px] text-mute">{t.phoneHint}</p>

        <details className="group mt-5 border-y border-line">
          <summary className="flex h-14 list-none items-center justify-between text-[15px]">
            <span className="font-medium">{t.where}</span>
            <span className="flex items-center gap-1.5 text-mute">
              {region || t.optional}
              <ChevronDown size={18} strokeWidth={1.5} className="transition-transform group-open:rotate-180" aria-hidden />
            </span>
          </summary>
          <div className="space-y-3 pb-4">
            <select value={region} onChange={(e) => setRegion(e.target.value)} aria-label={t.region} className={field}>
              <option value="">{t.region}</option>
              {REGIONS.map((r) => <option key={r}>{r}</option>)}
            </select>
            <input value={place} onChange={(e) => setPlace(e.target.value)} maxLength={MAX_PLACE} placeholder={t.place} aria-label={t.place} className={field} />
          </div>
        </details>

        {error && (
          <p role="alert" className="mt-5 rounded-xl bg-bad-wash px-4 py-3 text-[15px] text-bad-ink">
            {error === "errCode" ? t.errCode(codeLength) : t[error]}
          </p>
        )}

        <button type="submit" disabled={busy}
          className="mt-6 flex h-14 w-full items-center justify-center gap-2.5 rounded-xl bg-gold text-[17px] font-semibold transition-[background-color,transform] hover:bg-gold-press active:scale-[0.98] disabled:opacity-60">
          {busy ? <><Loader2 size={18} className="animate-spin" aria-hidden /> {t.busy}</> : t.submit}
        </button>
      </form>
      <p className="mt-8 text-center text-[14px] text-mute">
        <a href={`tel:${SUPPORT_TEL}`} className="num hover:text-ink">{t.call} {SUPPORT_PHONE}</a>
      </p>
    </main>
  );
}
