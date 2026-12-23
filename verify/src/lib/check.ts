import "server-only";
import { db } from "./db";
import { hashCode, hashIp, hashPhone } from "./codes";
import { normalizePhone } from "./format";
import { sendSms } from "./sms";
import { smsText, type CheckOutcome } from "./messages";

export interface CheckInput {
  code: string;
  token: string | null;
  phone: string | null;
  region: string | null;
  place: string | null;
  ip: string;
}

export async function allow(bucket: string, limit: number, seconds: number): Promise<boolean> {
  const [row] = await db()`select originalplus.rate_limit(${bucket}, ${limit}, ${seconds}) as ok`;
  return row.ok;
}

/**
 * Many people on one mobile network share an address, so the per-address limit
 * is generous. Guessing is stopped by the size of the code, not by this.
 */
export async function checkCode(input: CheckInput): Promise<CheckOutcome & { smsSent: boolean }> {
  const ip = hashIp(input.ip);
  const phone = input.phone ? hashPhone(input.phone) : null;

  const allowed = await Promise.all([
    allow(`check:${ip}`, 60, 600),
    phone ? allow(`check:${phone}`, 20, 3600) : true,
  ]);
  if (allowed.includes(false)) return { result: "TOO_MANY", smsSent: false };

  const [row] = await db()`
    select originalplus.check_code(
      ${hashCode(input.code)}, ${input.token}, ${input.token ? "QR" : "WEB"}, ${phone ?? ip},
      ${input.phone ? normalizePhone(input.phone).slice(-4) : null}, ${input.region}, ${input.place}) as outcome`;
  const outcome = row.outcome as CheckOutcome;

  // Tighter than the check limit: each message costs credit, and the number
  // typed in may belong to somebody else.
  let smsSent = false;
  if (input.phone && phone) {
    const smsAllowed = await Promise.all([allow(`sms:${phone}`, 6, 3600), allow(`sms:${ip}`, 40, 3600)]);
    if (!smsAllowed.includes(false)) smsSent = await sendSms(input.phone, smsText(outcome));
  }
  return { ...outcome, smsSent };
}

/** Vercel sets x-real-ip itself, so a caller cannot forge it there. */
export const clientIp = (h: Headers) =>
  h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0].trim() ?? "unknown";
