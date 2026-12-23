"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { allow, clientIp } from "@/lib/check";
import { encryptCode, hashCode, hashIp, newCode, newSerial, newToken } from "@/lib/codes";
import { db } from "@/lib/db";
import { CODE_LENGTH, isTzMobile } from "@/lib/format";
import { hashPassword, passwordMatches } from "@/lib/password";
import { audit, endSession, requireAdmin, startSession } from "@/lib/session";
import { sendSms } from "@/lib/sms";

export type FormState = { error?: string; done?: string } | null;

const field = (form: FormData, name: string, max = 200) => String(form.get(name) ?? "").trim().slice(0, max);
const isDuplicate = (err: unknown) => (err as { code?: string })?.code === "23505";
const isUuid = (v: string) => /^[0-9a-f-]{36}$/.test(v);

// ------------------------------------------------------------ signing in

export async function login(_: FormState, form: FormData): Promise<FormState> {
  const email = field(form, "email").toLowerCase();
  const password = String(form.get("password") ?? "").slice(0, 200);
  const ip = hashIp(clientIp(await headers()));
  const [byIp, byEmail] = await Promise.all([allow(`login:${ip}`, 20, 900), allow(`login:${hashIp(email)}`, 10, 900)]);
  if (!byIp || !byEmail) return { error: "Too many tries. Wait 15 minutes, then try again." };

  const [admin] = await db()`select id, password_hash, is_active from originalplus.admins where email = ${email}`;
  if (!(await passwordMatches(password, admin?.password_hash)) || !admin.is_active) {
    return { error: "Wrong email or password." };
  }
  await startSession(admin.id);
  redirect("/admin");
}

export async function logout() {
  await endSession();
  redirect("/admin/login");
}

export async function changePassword(_: FormState, form: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const current = String(form.get("current") ?? "");
  const next = String(form.get("next") ?? "");
  if (next.length < 10) return { error: "Use at least 10 characters for the new password." };
  if (!(await allow(`password:${admin.id}`, 10, 900))) return { error: "Too many tries. Wait 15 minutes, then try again." };
  const sql = db();
  const [row] = await sql`select password_hash from originalplus.admins where id = ${admin.id}`;
  if (!(await passwordMatches(current, row?.password_hash))) return { error: "The current password is wrong." };
  await sql`update originalplus.admins set password_hash = ${await hashPassword(next)} where id = ${admin.id}`;
  // Signs out every other phone and computer, then this one back in.
  await sql`delete from originalplus.sessions where admin_id = ${admin.id}`;
  await startSession(admin.id);
  await audit(admin, "PASSWORD_CHANGED");
  return { done: "Password changed. Other devices were signed out." };
}

export async function sendTestSms(_: FormState, form: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const phone = field(form, "phone", 20);
  if (!isTzMobile(phone)) return { error: "Enter a Tanzanian mobile number, for example 0712 345 678." };
  if (!(await allow(`testsms:${admin.id}`, 5, 3600))) return { error: "Five test messages an hour is the limit." };
  const sent = await sendSms(phone, "ORIGINAL PLUS: Huu ni ujumbe wa majaribio kutoka mfumo wa kuhakiki bidhaa.");
  revalidatePath("/admin/account");
  return sent ? { done: "The gateway accepted the message." } : { error: "The message was not sent. See the last reply below." };
}

// ------------------------------------------------------------ products

const PHOTO_TYPES = ["image/jpeg", "image/webp", "image/png"];

async function savePhoto(form: FormData): Promise<string | null> {
  const file = form.get("photo");
  if (!(file instanceof File) || file.size === 0) return null;
  if (!PHOTO_TYPES.includes(file.type) || file.size > 900_000) throw new Error("photo");
  const [row] = await db()`
    insert into originalplus.photos (mime, bytes) values (${file.type}, ${Buffer.from(await file.arrayBuffer())}) returning id`;
  return `/api/photo/${row.id}`;
}

export async function createProduct(_: FormState, form: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const name = field(form, "name", 80);
  const sku = field(form, "sku", 12).toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (!name) return { error: "Enter the product name." };
  if (sku.length < 2) return { error: "Enter a short code of at least 2 letters or numbers." };
  let id: string;
  try {
    const image = await savePhoto(form);
    const [row] = await db()`
      insert into originalplus.products (name, sku, size, image_url)
      values (${name}, ${sku}, ${field(form, "size", 30) || null}, ${image}) returning id`;
    id = row.id;
  } catch (err) {
    if (isDuplicate(err)) return { error: `The short code ${sku} is already used by another product.` };
    if ((err as Error).message === "photo") return { error: "Use a JPG, PNG or WebP photo." };
    throw err;
  }
  await audit(admin, "PRODUCT_ADDED", { sku });
  redirect(`/admin/products/${id}`);
}

export async function updateProduct(id: string, _: FormState, form: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const name = field(form, "name", 80);
  if (!isUuid(id) || !name) return { error: "Enter the product name." };
  let image: string | null;
  try { image = await savePhoto(form); } catch { return { error: "Use a JPG, PNG or WebP photo." }; }
  await db()`
    update originalplus.products
       set name = ${name}, size = ${field(form, "size", 30) || null}, image_url = coalesce(${image}, image_url)
     where id = ${id}`;
  await audit(admin, "PRODUCT_CHANGED", { id });
  revalidatePath("/admin", "layout");
  return { done: "Saved." };
}

// ------------------------------------------------------------ labels

export async function createBatch(productId: string, _: FormState, form: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const quantity = Number(field(form, "quantity", 10));
  if (!isUuid(productId) || !Number.isInteger(quantity) || quantity < 1 || quantity > 200_000) {
    return { error: "Enter how many labels you need, from 1 to 200,000." };
  }
  const expires = field(form, "expires", 10);
  const sql = db();
  const [product] = await sql`select sku from originalplus.products where id = ${productId}`;
  if (!product) return { error: "That product no longer exists." };

  // YP-2612-1, YP-2612-2: product, year and month, then a running number.
  const stamp = new Date(Date.now() + 3 * 3600_000).toISOString();
  const prefix = `${product.sku}-${stamp.slice(2, 4)}${stamp.slice(5, 7)}-`;
  for (let attempt = 0; attempt < 5; attempt++) {
    const [{ next }] = await sql`
      select coalesce(max(substring(batch_code from ${prefix.length + 1})::int), 0) + 1 as next
        from originalplus.batches where batch_code ~ ${`^${prefix}[0-9]+$`}`;
    let id: string;
    try {
      const [row] = await sql`
        insert into originalplus.batches (product_id, batch_code, planned_quantity, code_length, expires_at, created_by)
        values (${productId}, ${prefix + next}, ${quantity}, ${CODE_LENGTH}, ${/^\d{4}-\d\d-\d\d$/.test(expires) ? expires : null}, ${admin.id})
        returning id`;
      id = row.id;
    } catch (err) {
      if (isDuplicate(err)) continue;
      throw err;
    }
    await audit(admin, "BATCH_CREATED", { batch: prefix + next, quantity });
    redirect(`/admin/batches/${id}`);
  }
  return { error: "Could not name the batch. Try again." };
}

const CHUNK = 2000;

/** Makes the next group of labels. The page calls it until none are left. */
export async function makeLabels(batchId: string): Promise<{ made: number; total: number; error?: string }> {
  const admin = await requireAdmin();
  if (!isUuid(batchId)) return { made: 0, total: 0, error: "Unknown batch" };
  const result = await db().begin(async (tx) => {
    // The lock stops two open tabs from both making label number 1.
    const [b] = await tx`select * from originalplus.batches where id = ${batchId} for update`;
    if (!b || !["DRAFT", "READY"].includes(b.status)) throw new Error("This batch cannot take more labels");
    const count = Math.min(CHUNK, b.planned_quantity - b.generated_quantity);
    if (count > 0) {
      const rows = Array.from({ length: count }, (_, i) => {
        const code = newCode(b.code_length);
        return {
          batch_id: b.id, product_id: b.product_id, position: b.generated_quantity + i + 1,
          serial: newSerial(), token: newToken(), code_hmac: hashCode(code), code_cipher: encryptCode(code),
        };
      });
      await tx`insert into originalplus.units ${tx(rows)}`;
    }
    const made = b.generated_quantity + Math.max(count, 0);
    await tx`update originalplus.batches set generated_quantity = ${made},
               status = ${made >= b.planned_quantity ? "READY" : "DRAFT"} where id = ${batchId}`;
    return { made, total: b.planned_quantity as number };
  }).catch((err: Error) => ({ made: 0, total: 0, error: isDuplicate(err) ? "retry" : err.message }));
  if (result.made && result.made === result.total) {
    await audit(admin, "LABELS_MADE", { batch: batchId, quantity: result.total });
    revalidatePath(`/admin/batches/${batchId}`);
  }
  return result;
}

export async function activateLabels(batchId: string, _: FormState, form: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const quantity = Number(field(form, "quantity", 10));
  if (!isUuid(batchId) || !Number.isInteger(quantity) || quantity < 1) return { error: "Enter how many labels are on products." };
  const [{ done }] = await db()`select originalplus.activate(${batchId}, ${quantity}) as done`;
  if (!done) return { error: "No labels were waiting to be activated." };
  await audit(admin, "LABELS_ACTIVATED", { batch: batchId, quantity: done });
  revalidatePath("/admin", "layout");
  return { done: `${done.toLocaleString("en-US")} labels are live. Customers can check them now.` };
}

export async function batchAction(batchId: string, action: "cancel_unused" | "recall" | "reset_demo"): Promise<FormState> {
  const admin = await requireAdmin();
  if (!isUuid(batchId)) return { error: "Unknown batch" };
  const sql = db();
  const [{ n }] =
    action === "cancel_unused" ? await sql`select originalplus.cancel_unused(${batchId}) as n`
    : action === "recall" ? await sql`select originalplus.recall(${batchId}) as n`
    : await sql`select originalplus.reset_demo(${batchId}) as n`;
  await audit(admin, action.toUpperCase(), { batch: batchId, labels: n });
  revalidatePath("/admin", "layout");
  const count = Number(n).toLocaleString("en-US");
  return {
    done: action === "cancel_unused" ? `${count} unused labels cancelled.`
      : action === "recall" ? `${count} labels recalled. Customers are told not to use the product.`
      : `${count} demo labels are as good as new.`,
  };
}

export async function resolveAlert(id: string) {
  const admin = await requireAdmin();
  if (!isUuid(id)) return;
  await db()`update originalplus.alerts set status = 'RESOLVED', updated_at = now() where id = ${id}`;
  await audit(admin, "ALERT_RESOLVED", { id });
  revalidatePath("/admin", "layout");
}
