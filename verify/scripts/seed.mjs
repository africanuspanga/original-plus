/**
 * Adds the five products and the owner's login. Safe to run again: it never
 * changes a product or a password that is already there.
 *
 *   OWNER_EMAIL=... OWNER_PASSWORD=... node --env-file=.env.local scripts/seed.mjs
 */
import crypto from "node:crypto";
import postgres from "postgres";

const { DATABASE_URL, OWNER_EMAIL, OWNER_PASSWORD } = process.env;
const local = /@(localhost|127\.0\.0\.1)[:/]/.test(DATABASE_URL);
const sql = postgres(DATABASE_URL, { ssl: local ? false : "require", prepare: false, max: 1 });

const PRODUCTS = [
  ["Yellow Plus Strong Whitening Cream", "YP", "300g", "/products/yellow-plus.jpg"],
  ["Glow Plus Face Cream", "GPF", "50g", "/products/glow-plus-face-cream.jpg"],
  ["Glow Plus Oil", "GPO", "250ml", "/products/glow-plus-oil.jpg"],
  ["Active Serum", "AS", "30ml", "/products/active-serum.jpg"],
  ["Booster White Serum", "BWS", "50ml", "/products/booster-white-serum.jpg"],
];
for (const [i, [name, sku, size, image]] of PRODUCTS.entries()) {
  await sql`insert into originalplus.products (name, sku, size, image_url, created_at)
            values (${name}, ${sku}, ${size}, ${image}, now() + make_interval(secs => ${i}))
            on conflict (sku) do nothing`;
}
if (OWNER_EMAIL && OWNER_PASSWORD) {
  const salt = crypto.randomBytes(16);
  const key = crypto.scryptSync(OWNER_PASSWORD.normalize("NFKC"), salt, 32, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
  const hash = `scrypt.${salt.toString("base64url")}.${key.toString("base64url")}`;
  await sql`insert into originalplus.admins (email, password_hash) values (${OWNER_EMAIL.toLowerCase()}, ${hash})
            on conflict (email) do nothing`;
}
const [n] = await sql`select (select count(*)::int from originalplus.products) as products, (select count(*)::int from originalplus.admins) as admins`;
console.log(`${n.products} products, ${n.admins} login`);
await sql.end();
