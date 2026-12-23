/**
 * Creates the "originalplus" section and its own user in the Supabase
 * database. Runs once. It only ever adds: if the section exists it stops.
 *
 *   SUPABASE_ACCESS_TOKEN=... SUPABASE_PROJECT_ID=... APP_DB_PASSWORD=... node scripts/setup-db.mjs
 */
import fs from "node:fs/promises";

const { SUPABASE_ACCESS_TOKEN: token, SUPABASE_PROJECT_ID: ref, APP_DB_PASSWORD: password } = process.env;
if (!token || !ref || !password) throw new Error("SUPABASE_ACCESS_TOKEN, SUPABASE_PROJECT_ID and APP_DB_PASSWORD are required");
if (!/^[A-Za-z0-9_-]{24,}$/.test(password)) throw new Error("APP_DB_PASSWORD must be 24 or more letters, digits, - or _");

async function run(query) {
  const res = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query }),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${res.status} ${text.slice(0, 600)}`);
  return JSON.parse(text);
}

const [{ found }] = await run(`select (select count(*) from pg_namespace where nspname = 'originalplus')
  + (select count(*) from pg_roles where rolname = 'originalplus_app') as found`);
if (Number(found) > 0) {
  console.log("The originalplus section or user already exists. Nothing was changed.");
  process.exit(0);
}
const sql = (name) => fs.readFile(new URL(`../supabase/${name}`, import.meta.url), "utf8");
await run(await sql("0001_schema.sql"));
console.log("Section created");
await run((await sql("0002_app_user.sql")).replaceAll("__PASSWORD__", password));
console.log("User created");
