/** Every SMS must stay under 130 characters, so it is always charged as one. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { smsText, SMS_LIMIT, WEB_COPY } from "../src/lib/messages.ts";
import { SUPPORT } from "../src/lib/brand.ts";

const products = [
  {},
  { product: "Glow Plus Oil", size: "250ml" },
  { product: "Yellow Plus Strong Whitening Cream", size: "300g · jar" },
  { product: "Glow Plus Face Cream with Vitamin C, Glutathione and a very long name", size: "1000ml" },
  { product: "A".repeat(80) },
  { product: "Crème “Éclat” ✨", size: "50ml" },
];

for (const result of Object.keys(WEB_COPY)) {
  test(`${result} fits in one SMS`, () => {
    for (const p of products) {
      const sms = smsText({ ...p, result, serial: "ABCDEFGHIJKL-000123", check_number: 1000 });
      assert.ok(sms.length < 130 && SMS_LIMIT < 130, `${sms.length}: ${sms}`);
      assert.match(sms, /^ORIGINAL PLUS: [\x20-\x7e]+\.$/, sms);
      if (result === "GENUINE" || result === "TOO_MANY") continue;
      for (const { phone } of SUPPORT) assert.ok(sms.includes(phone.replace(/ /g, "")), sms);
    }
  });
}
