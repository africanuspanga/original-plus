/**
 * Makes the demonstration sheet: four labels, two genuine and two fake, with
 * three products. Creates the DEMO-1 batch if it is not there yet.
 *
 *   node --conditions=react-server --import tsx --env-file=.env.live scripts/demo-labels.mts out.pdf
 */
import fs from "node:fs/promises";
import postgres from "postgres";
import { decryptCode, encryptCode, hashCode, newCode, newSerial, newToken } from "../src/lib/codes";
import { drawLabel, HAIR, INK, LABEL_H, LABEL_W, mm, openKit, SOFT, type Label } from "../src/lib/label-art";

const out = process.argv[2];
if (!out) throw new Error("Where should the PDF go?");
const local = /@(localhost|127\.0\.0\.1)[:/]/.test(process.env.DATABASE_URL!);
const sql = postgres(process.env.DATABASE_URL!, { ssl: local ? false : "require", prepare: false, max: 1 });

const products = await sql`select id, sku, name, size from originalplus.products where sku in ('YP', 'GPF', 'GPO')`;
const by = (sku: string) => products.find((p) => p.sku === sku)!;
// Yellow Plus genuine, Face Cream genuine, Yellow Plus whose code "four people" already used.
const PLAN = [["YP", 0], ["GPF", 0], ["YP", 4]] as const;

await sql.begin(async (tx) => {
  const [made] = await tx`
    insert into originalplus.batches (product_id, batch_code, planned_quantity, generated_quantity, status, is_demo, activated_at)
    values (${by("YP").id}, 'DEMO-1', 3, 3, 'ACTIVE', true, now()) on conflict (batch_code) do nothing returning id`;
  if (!made) return;
  for (const [i, [sku, used]] of PLAN.entries()) {
    const code = newCode(10);
    await tx`insert into originalplus.units (batch_id, product_id, position, serial, token, code_hmac, code_cipher, status, activated_at,
                                             demo_checks, check_count, person_count, first_checked_at)
             values (${made.id}, ${by(sku).id}, ${i + 1}, ${newSerial()}, ${newToken()}, ${hashCode(code)}, ${encryptCode(code)}, 'ACTIVE', now(),
                     ${used}, ${used}, ${used}, ${used ? new Date() : null})`;
  }
});
const rows = await sql`
  select u.serial, u.token, u.code_cipher, p.name, p.size from originalplus.units u
    join originalplus.products p on p.id = u.product_id join originalplus.batches b on b.id = u.batch_id
   where b.batch_code = 'DEMO-1' order by u.position`;
const [yellow, face, copied] = rows.map((r): Label => ({ serial: r.serial, token: r.token, code: decryptCode(r.code_cipher), product: r.name, size: r.size }));
// Looks right, but nothing in it exists in the system. That is what a forger can print.
const forged: Label = { serial: newSerial(), token: newToken(), code: newCode(10), product: by("GPO").name, size: by("GPO").size };
await sql.end();

const kit = await openKit();
kit.doc.setTitle("Original Plus demo labels");
kit.doc.setAuthor("Original Plus"); kit.doc.setCreator("Original Plus"); kit.doc.setProducer("Original Plus");
const page = kit.doc.addPage([mm(210), mm(297)]);
const top = (v: number) => mm(297 - v);
const text = (t: string, x: number, y: number, size: number, font = kit.regular, color = INK) => page.drawText(t, { x: mm(x), y: top(y), size, font, color });

const M = 17;
const logoH = 11;
page.drawImage(kit.logo, { x: mm(M), y: top(16 + logoH), height: mm(logoH), width: mm((logoH * kit.logo.width) / kit.logo.height) });
text("Original Plus", M + 16, 21, 15, kit.bold);
text("Demo labels", M + 16, 26.3, 10.5, kit.regular, SOFT);

const SCALE = 1.86;
const [W, H] = [LABEL_W * SCALE, LABEL_H * SCALE];
const GAP = 210 - 2 * M - 2 * W;
const cells: [Label, string, string][] = [
  [yellow, "Genuine", "First check: Bidhaa ni halisi"],
  [face, "Genuine", "First check: Bidhaa ni halisi"],
  [forged, "Fake", "Original Plus never made this QR code"],
  [copied, "Fake", "A real code, copied and already used by others"],
];
cells.forEach(([label, title, note], i) => {
  const x = M + (i % 2) * (W + GAP);
  const y = 40 + Math.floor(i / 2) * (H + 28);
  page.drawRectangle({ x: mm(x), y: top(y + H), width: mm(W), height: mm(H), borderColor: HAIR, borderWidth: 0.6 });
  drawLabel(kit, page, label, mm(x), top(y + H), SCALE);
  text(title, x, y + H + 7, 12, kit.bold);
  text(note, x, y + H + 12, 9.5, kit.regular, SOFT);
});
page.drawLine({ start: { x: mm(M), y: top(257) }, end: { x: mm(210 - M), y: top(257) }, thickness: 0.6, color: HAIR });
const steps = [
  "Scan a label with the phone camera and type the 10 numbers in the grey strip.",
  "Add a phone number to get the answer by SMS, then press Hakiki.",
  "A genuine code passes once. To show it again: Products, Yellow Plus, DEMO-1, Reset demo.",
];
steps.forEach((line, i) => {
  text(String(i + 1), M, 264.5 + i * 6, 9.5, kit.bold);
  text(line, M + 5, 264.5 + i * 6, 9.5);
  if (kit.regular.widthOfTextAtSize(line, 9.5) > mm(210 - 2 * M - 5)) throw new Error(`Too wide: ${line}`);
});
await fs.writeFile(out, await kit.doc.save());
console.log(JSON.stringify({ yellow, face, forged, copied }));
