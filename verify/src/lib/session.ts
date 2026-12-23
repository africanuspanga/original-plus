import "server-only";
import crypto from "node:crypto";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "./db";

const COOKIE = "op_session";
const DAYS = 14;

export interface Admin {
  id: string;
  email: string;
}

const fingerprint = (token: string) => crypto.createHash("sha256").update(token).digest("hex");

/** The cookie holds a random key. The database keeps only its fingerprint. */
export async function startSession(adminId: string) {
  const token = crypto.randomBytes(32).toString("base64url");
  const sql = db();
  await sql`delete from originalplus.sessions where expires_at < now()`;
  await sql`insert into originalplus.sessions (token_hash, admin_id, expires_at)
            values (${fingerprint(token)}, ${adminId}, now() + make_interval(days => ${DAYS}))`;
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production" && !process.env.INSECURE_COOKIES,
    sameSite: "lax",
    path: "/",
    maxAge: DAYS * 86400,
  });
}

export async function endSession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await db()`delete from originalplus.sessions where token_hash = ${fingerprint(token)}`;
  jar.delete(COOKIE);
}

export const getAdmin = cache(async (): Promise<Admin | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const [admin] = await db()<Admin[]>`
    select a.id, a.email
      from originalplus.sessions s join originalplus.admins a on a.id = s.admin_id
     where s.token_hash = ${fingerprint(token)} and s.expires_at > now() and a.is_active`;
  return admin ?? null;
});

/** For pages and server actions. Every one of them calls this itself. */
export async function requireAdmin(): Promise<Admin> {
  const admin = await getAdmin();
  if (!admin) redirect("/admin/login");
  return admin;
}

export async function audit(admin: Admin, action: string, detail: Record<string, string | number | boolean | null> = {}) {
  const sql = db();
  await sql`insert into originalplus.audit_log (admin_email, action, detail)
            values (${admin.email}, ${action}, ${sql.json(detail)})`;
}
