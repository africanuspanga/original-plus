import "server-only";
import { db } from "./db";
import { hashPhone } from "./codes";
import { normalizePhone } from "./format";
import { SMS_LIMIT } from "./messages";

/**
 * SMS leaves through our own small service on the server whose address
 * Mobishastra trusts. That service holds the gateway password and the UJUMBE
 * sender name. This side only knows its address and a shared key.
 */
const relay = () => ({ url: process.env.SMS_RELAY_URL, key: process.env.SMS_RELAY_KEY });

async function callRelay(body: Record<string, unknown>): Promise<{ ok: boolean; text: string }> {
  const { url, key } = relay();
  if (!url || !key) return { ok: false, text: "SMS service is not connected" };
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-relay-key": key },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
      cache: "no-store",
    });
    return { ok: res.ok, text: (await res.text()).trim().slice(0, 300) };
  } catch (err) {
    return { ok: false, text: err instanceof Error ? err.message : "SMS request failed" };
  }
}

/**
 * The gateway answers HTTP 200 even when it refuses, and several refusals
 * ("No More Credits") contain no word like error. Only an explicit success
 * counts as sent.
 */
export const wasAccepted = (text: string) => /^000\b/.test(text) || /send success/i.test(text);

/** Never throws: the customer still sees the answer on screen if the SMS fails. */
export async function sendSms(to: string, text: string): Promise<boolean> {
  const body = text.slice(0, SMS_LIMIT);
  const { url } = relay();
  const reply = await callRelay({ to: normalizePhone(to), text: body });
  const sent = reply.ok && wasAccepted(reply.text);
  try {
    await db()`
      insert into originalplus.sms_log (phone_hash, phone_last4, body, status, response)
      values (${hashPhone(to)}, ${normalizePhone(to).slice(-4)}, ${body},
              ${!url ? "SKIPPED" : sent ? "SENT" : "FAILED"}, ${reply.text})`;
  } catch (err) {
    console.error("[sms log]", err);
  }
  return sent;
}

/** "Tanzania (+255) = 884," -> 884 */
export function parseBalance(text: string): number | null {
  const match = text.match(/=\s*([\d,]+)/);
  return match ? Number(match[1].replace(/,/g, "")) : null;
}

export async function smsCredit(): Promise<number | null> {
  const reply = await callRelay({ action: "balance" });
  return reply.ok ? parseBalance(reply.text) : null;
}
