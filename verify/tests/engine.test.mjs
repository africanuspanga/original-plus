/** Runs the check engine against a throwaway local database. Never point it at the live one. */
import assert from "node:assert/strict";
import test, { after, before } from "node:test";
import postgres from "postgres";

const url = process.env.DATABASE_URL;
if (!/@127\.0\.0\.1:55432\//.test(url)) throw new Error("These tests only run on the local test database");
// The app's own user may hold 20 connections, so the tests stay just under that
const sql = postgres(url, { prepare: false, max: 18 });
let batch, product, n = 0;

async function unit(status = "ACTIVE") {
  n++;
  const [u] = await sql`insert into originalplus.units (batch_id, product_id, position, serial, token, code_hmac, code_cipher, status)
    values (${batch}, ${product}, ${n}, ${"T-" + n}, ${"tok" + String(n).padStart(5, "0")}, ${"hmac" + n}, 'x', ${status}) returning *`;
  return u;
}
const check = async (u, person, over = {}) => (await sql`select originalplus.check_code(
  ${over.code ?? u.code_hmac}, ${"token" in over ? over.token : u.token}, 'QR', ${person}, '1234', 'Mwanza', 'Duka') as r`)[0].r;
const age = (u) => sql`update originalplus.checks set created_at = created_at - interval '1 minute' where unit_id = ${u.id}`;

before(async () => {
  [{ id: product }] = await sql`insert into originalplus.products (name, sku) values ('Test', ${"T" + Date.now()}) returning id`;
  [{ id: batch }] = await sql`insert into originalplus.batches (product_id, batch_code, planned_quantity, status, is_demo)
    values (${product}, ${"T" + Date.now()}, 100, 'ACTIVE', true) returning id`;
});
after(async () => {
  await sql`delete from originalplus.batches where id = ${batch}`;
  await sql`delete from originalplus.products where id = ${product}`;
  await sql.end();
});

test("first check is genuine, the next person is told it was used, the third that it is copied", async () => {
  const u = await unit();
  assert.equal((await check(u, "a")).result, "GENUINE"); await age(u);
  const second = await check(u, "b"); await age(u);
  assert.equal(second.result, "ALREADY_USED"); assert.equal(second.check_number, 2);
  assert.equal((await check(u, "c")).result, "COPIED");
  const [a] = await sql`select * from originalplus.alerts where unit_id = ${u.id}`;
  assert.equal(a.kind, "COPIED_CODE");
});
test("a repeated request within ten seconds gets the same answer and counts once", async () => {
  const u = await unit();
  assert.equal((await check(u, "a")).result, "GENUINE");
  assert.equal((await check(u, "a")).result, "GENUINE");
  assert.equal((await sql`select check_count from originalplus.units where id = ${u.id}`)[0].check_count, 1);
});
test("the buyer checking again later is not called copied", async () => {
  const u = await unit();
  await check(u, "a"); await age(u);
  assert.equal((await check(u, "a")).result, "ALREADY_USED");
});
test("25 phones at the same moment: exactly one is genuine", async () => {
  const u = await unit();
  const all = await Promise.all(Array.from({ length: 25 }, (_, i) => check(u, "p" + i)));
  assert.equal(all.filter((r) => r.result === "GENUINE").length, 1);
  assert.deepEqual(all.map((r) => r.check_number).sort((a, b) => a - b), Array.from({ length: 25 }, (_, i) => i + 1));
});
test("wrong code, unknown code, unknown label", async () => {
  const u = await unit(); const other = await unit();
  assert.equal((await check(u, "a", { code: "nope" })).result, "WRONG_CODE");
  assert.equal((await check(u, "a", { code: other.code_hmac })).result, "WRONG_CODE");
  assert.equal((await check(u, "a", { code: "nope", token: null })).result, "UNKNOWN_CODE");
  assert.equal((await check(u, "a", { token: "zzzzzzzz" })).result, "UNKNOWN_LABEL");
  assert.equal((await check(u, "a", { token: null })).result, "GENUINE");
});
test("five wrong codes raise a guessing alert", async () => {
  const u = await unit();
  for (let i = 0; i < 5; i++) await check(u, "a", { code: "nope" });
  assert.equal((await sql`select kind from originalplus.alerts where unit_id = ${u.id}`)[0].kind, "GUESSING");
});
test("labels that were not activated, cancelled or recalled never pass", async () => {
  for (const [status, result] of [["PRINTED", "NOT_ACTIVE"], ["CANCELLED", "CANCELLED"], ["RECALLED", "RECALLED"]]) {
    const u = await unit(status);
    assert.equal((await check(u, "a")).result, result);
    assert.equal((await sql`select check_count from originalplus.units where id = ${u.id}`)[0].check_count, 0);
  }
});
test("a demo label that starts out copied stays copied after a reset", async () => {
  const u = await unit();
  await sql`update originalplus.units set demo_checks = 4, check_count = 4, person_count = 4 where id = ${u.id}`;
  assert.equal((await check(u, "a")).result, "COPIED");
  await sql`select originalplus.reset_demo(${batch})`;
  assert.equal((await check(u, "b")).result, "COPIED");
});
test("resetting a demo while people are checking never fails", async () => {
  const labels = [await unit(), await unit(), await unit()];
  for (let round = 0; round < 15; round++) {
    await Promise.all([
      ...Array.from({ length: 14 }, (_, i) => check(labels[i % 3], `r${round}-${i}`)),
      sql`select originalplus.reset_demo(${batch})`, sql`select originalplus.reset_demo(${batch})`,
    ]);
  }
});
test("reset works on demo batches only", async () => {
  assert.ok((await sql`select originalplus.reset_demo(${batch}) as n`)[0].n > 0);
  await sql`update originalplus.batches set is_demo = false where id = ${batch}`;
  await assert.rejects(sql`select originalplus.reset_demo(${batch})`, /demo/);
});
test("the limiter stops at its limit, also under load", async () => {
  const b = "t:" + Date.now();
  const r = await Promise.all(Array.from({ length: 20 }, () => sql`select originalplus.rate_limit(${b}, 5, 60) as ok`));
  assert.equal(r.filter((x) => x[0].ok).length, 5);
});
