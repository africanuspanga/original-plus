import "server-only";
import crypto from "node:crypto";

const scrypt = (password: string, salt: Buffer) =>
  new Promise<Buffer>((resolve, reject) =>
    crypto.scrypt(password.normalize("NFKC"), salt, 32, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }, (err, key) =>
      err ? reject(err) : resolve(key)));

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16);
  return `scrypt.${salt.toString("base64url")}.${(await scrypt(password, salt)).toString("base64url")}`;
}

/** Used when the email is unknown, so both failures take the same time. */
const NOBODY = `scrypt.${Buffer.alloc(16).toString("base64url")}.${Buffer.alloc(32).toString("base64url")}`;

export async function passwordMatches(password: string, stored: string | undefined): Promise<boolean> {
  const [, salt, key] = (stored ?? NOBODY).split(".");
  const expected = Buffer.from(key, "base64url");
  const actual = await scrypt(password, Buffer.from(salt, "base64url"));
  return crypto.timingSafeEqual(actual, expected) && stored !== undefined;
}
