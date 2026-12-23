import { SUPPORT } from "./brand";

export type CheckResult =
  | "GENUINE" | "ALREADY_USED" | "COPIED" | "WRONG_CODE" | "UNKNOWN_CODE"
  | "UNKNOWN_LABEL" | "NOT_ACTIVE" | "CANCELLED" | "RECALLED" | "TOO_MANY";

export type Tone = "good" | "warn" | "bad";
export type Lang = "sw" | "en";

export interface CheckOutcome {
  result: CheckResult;
  product?: string;
  size?: string | null;
  image?: string | null;
  serial?: string;
  check_number?: number;
  people?: number;
  first_checked_at?: string | null;
  expired?: boolean;
}

export const TONE: Record<CheckResult, Tone> = {
  GENUINE: "good",
  ALREADY_USED: "warn", COPIED: "bad", NOT_ACTIVE: "warn", RECALLED: "bad", TOO_MANY: "warn",
  WRONG_CODE: "warn", UNKNOWN_CODE: "bad", UNKNOWN_LABEL: "bad", CANCELLED: "bad",
};

/** Short names used in the owner's dashboard. */
export const RESULT_LABEL: Record<CheckResult, string> = {
  GENUINE: "Genuine",
  ALREADY_USED: "Already used",
  COPIED: "Copied code",
  WRONG_CODE: "Wrong code",
  UNKNOWN_CODE: "Unknown code",
  UNKNOWN_LABEL: "Fake label",
  NOT_ACTIVE: "Not activated",
  CANCELLED: "Cancelled label",
  RECALLED: "Recalled",
  TOO_MANY: "Too many tries",
};

type Copy = { title: string; body: string };

export const WEB_COPY: Record<CheckResult, Record<Lang, Copy>> = {
  GENUINE: {
    sw: { title: "Bidhaa ni halisi", body: "Hii ni mara ya kwanza namba hii kuhakikiwa. Bidhaa yako imetoka Original Plus." },
    en: { title: "Genuine product", body: "This is the first time this code has been checked. Your product comes from Original Plus." },
  },
  ALREADY_USED: {
    sw: { title: "Namba imeshatumika", body: "Kila namba hutumika mara moja. Kama si wewe uliyeihakiki, bidhaa hii inaweza kuwa bandia. Tuandikie WhatsApp." },
    en: { title: "Code already used", body: "Each code works once. If it was not you who checked it before, this product may be fake. Message us on WhatsApp." },
  },
  COPIED: {
    sw: { title: "Namba imenakiliwa", body: "Watu kadhaa tofauti wameshahakiki namba hii. Usitumie bidhaa hii. Tuandikie WhatsApp." },
    en: { title: "This code was copied", body: "Several different people have already checked this code. Do not use this product. Message us on WhatsApp." },
  },
  WRONG_CODE: {
    sw: { title: "Namba hailingani", body: "Namba uliyoandika si ya lebo hii. Angalia tarakimu kisha ujaribu tena." },
    en: { title: "Code does not match", body: "The code you entered does not belong to this label. Check the digits and try again." },
  },
  UNKNOWN_CODE: {
    sw: { title: "Namba haitambuliki", body: "Namba hii haipo kwenye mfumo wetu. Angalia tarakimu. Kama ziko sahihi, bidhaa hii si ya Original Plus." },
    en: { title: "Code not recognised", body: "This code is not in our system. Check the digits. If they are correct, this product is not from Original Plus." },
  },
  UNKNOWN_LABEL: {
    sw: { title: "Lebo hii ni bandia", body: "QR code hii haikutolewa na Original Plus. Usitumie bidhaa hii. Tuandikie WhatsApp utuambie ulikoinunua." },
    en: { title: "This label is fake", body: "Original Plus never issued this QR code. Do not use this product. Message us on WhatsApp and tell us where you bought it." },
  },
  NOT_ACTIVE: {
    sw: { title: "Haijaruhusiwa kuuzwa", body: "Lebo hii ni yetu, lakini bidhaa haijaruhusiwa kuuzwa. Tuandikie WhatsApp kabla ya kuitumia." },
    en: { title: "Not released for sale", body: "The label is ours, but this product has not been released for sale. Message us on WhatsApp before you use it." },
  },
  CANCELLED: {
    sw: { title: "Lebo imefutwa", body: "Lebo hii ilifutwa na haipaswi kuwa kwenye bidhaa. Usiitumie. Tuandikie WhatsApp." },
    en: { title: "Cancelled label", body: "This label was cancelled and should not be on any product. Do not use it. Message us on WhatsApp." },
  },
  RECALLED: {
    sw: { title: "Imeondolewa sokoni", body: "Original Plus imeiondoa bidhaa hii sokoni. Usiitumie. Tuandikie WhatsApp." },
    en: { title: "Product recalled", body: "Original Plus has taken this product off the market. Do not use it. Message us on WhatsApp." },
  },
  TOO_MANY: {
    sw: { title: "Subiri kidogo", body: "Umejaribu mara nyingi. Subiri dakika 10 kisha ujaribu tena." },
    en: { title: "Please wait", body: "Too many tries. Wait 10 minutes, then try again." },
  },
};

/** The owner's limit: well inside one SMS (160), so a message is never charged as two. */
export const SMS_LIMIT = 129;

/** Shortens a name at a word, so it never ends halfway through one. */
const fit = (name: string, max: number) => (name.length > max ? name.slice(0, max + 1).replace(/\s+\S*$/, "") : name);

/**
 * Plain characters only: a single curly quote or accent moves the message to
 * the 70 character alphabet and doubles its price.
 */
export function smsText(o: CheckOutcome): string {
  const plain = (t: string) => t.replace(/[^\x20-\x7e]/g, "").replace(/\s+/g, " ").trim();
  const product = fit(plain([o.product, o.size?.split("·")[0]].filter(Boolean).join(" ")), 40) || "Bidhaa";
  const ref = o.serial ? ` Lebo ${o.serial}.` : "";

  const text: string = {
    GENUINE: `${product} ni HALISI. Asante kwa kuhakiki.${ref}`,
    ALREADY_USED: `TAHADHARI. Namba hii imeshatumika mara ${o.check_number}. Kama si wewe, huenda ni bandia.`,
    COPIED: "TAHADHARI. Namba hii imenakiliwa. Usitumie bidhaa hii.",
    WRONG_CODE: "Namba uliyoandika si ya lebo hii. Angalia tarakimu kisha ujaribu tena.",
    UNKNOWN_CODE: "Namba hii HAITAMBULIKI. Kama umeiandika sawa, bidhaa hii ni bandia.",
    UNKNOWN_LABEL: "Lebo hii ni BANDIA. Usitumie bidhaa hii.",
    NOT_ACTIVE: `${product} haijaruhusiwa kuuzwa. Usiitumie bado.`,
    CANCELLED: "Lebo hii ilifutwa. Usitumie bidhaa hii.",
    RECALLED: `${product} imeondolewa sokoni. Usiitumie.`,
    TOO_MANY: "Umejaribu mara nyingi. Subiri dakika 10.",
  }[o.result];

  const contact = o.result === "GENUINE" || o.result === "TOO_MANY" ? ""
    : ` WhatsApp ${SUPPORT.map((s) => s.phone.replace(/ /g, "")).join(" au ")}.`;
  return plain(`ORIGINAL PLUS: ${text}${contact}`).slice(0, SMS_LIMIT);
}
