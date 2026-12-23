import "server-only";
import crypto from "node:crypto";
import { digitsOnly, normalizePhone } from "./format";

// No I, L, O or U on the printed serial: nothing reads as a 1 or a 0.
const SERIAL = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const TOKEN = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";

const random = (alphabet: string, length: number) =>
  Array.from({ length }, () => alphabet[crypto.randomInt(alphabet.length)]).join("");

export const newSerial = () => `OP-${random(SERIAL, 4)}-${random(SERIAL, 4)}`;

/**
 * Eight characters keeps the QR address at 42 bytes, the most a 29 module
 * symbol can hold at error level M. One more would push it to 33 modules and
 * make every square on a small label harder for a cheap camera to read.
 */
export const TOKEN_LENGTH = 8;
export const newToken = () => random(TOKEN, TOKEN_LENGTH);
export const isToken = (raw: string) => /^[A-Za-z0-9]{8}$/.test(raw);

/** Digits only, never starting with 0: people drop a leading zero when they type. */
export const newCode = (length: number) => random("123456789", 1) + random("0123456789", length - 1);

function secret(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

const hmac = (key: string, value: string) => crypto.createHmac("sha256", key).update(value).digest("hex");

export const hashCode = (code: string) => hmac(secret("CODE_SECRET"), digitsOnly(code));
export const hashPhone = (phone: string) => hmac(secret("PERSON_SECRET"), `tel:${normalizePhone(phone)}`);
export const hashIp = (ip: string) => hmac(secret("PERSON_SECRET"), `ip:${ip}`);

export function encryptCode(code: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", Buffer.from(secret("PRINT_KEY"), "hex"), iv);
  const body = Buffer.concat([cipher.update(code, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), body].map((b) => b.toString("base64url")).join(".");
}

export function decryptCode(payload: string): string {
  const [iv, tag, body] = payload.split(".").map((p) => Buffer.from(p, "base64url"));
  const decipher = crypto.createDecipheriv("aes-256-gcm", Buffer.from(secret("PRINT_KEY"), "hex"), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(body), decipher.final()]).toString("utf8");
}
