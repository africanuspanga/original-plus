import { decryptCode } from "@/lib/codes";
import { db } from "@/lib/db";
import { labelUrl } from "@/lib/label-art";
import { labelSheet, PER_FILE } from "@/lib/label-sheet";
import { audit, getAdmin } from "@/lib/session";

export const maxDuration = 60;

/** The print files. They hold every hidden code in plain text, so each download is recorded. */
export async function GET(request: Request, { params }: RouteContext<"/api/admin/batches/[id]/labels">) {
  const admin = await getAdmin();
  if (!admin) return new Response("Sign in first", { status: 401 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return new Response("Not found", { status: 404 });

  const sql = db();
  const [batch] = await sql`
    select b.batch_code, b.generated_quantity, p.name
      from originalplus.batches b join originalplus.products p on p.id = b.product_id where b.id = ${id}`;
  if (!batch) return new Response("Not found", { status: 404 });

  const query = new URL(request.url).searchParams;
  const csv = query.get("format") === "csv";
  const part = Math.max(1, Number(query.get("part")) || 1);
  const first = csv ? 1 : (part - 1) * PER_FILE + 1;
  const rows = await sql`
    select u.position, u.serial, u.token, u.code_cipher, p.name, p.size
      from originalplus.units u join originalplus.products p on p.id = u.product_id
     where u.batch_id = ${id} and u.position >= ${first} ${csv ? sql`` : sql`and u.position < ${first + PER_FILE}`}
     order by u.position`;
  if (rows.length === 0) return new Response("No labels in this part", { status: 404 });

  await audit(admin, "PRINT_FILE_DOWNLOADED", { batch: batch.batch_code, first, labels: rows.length, format: csv ? "csv" : "pdf" });
  const headers = (name: string, type: string) => ({
    "Content-Type": type, "Content-Disposition": `attachment; filename="${name}"`, "Cache-Control": "no-store",
  });

  if (csv) {
    const lines = rows.map((r) => `${r.position},${r.serial},${decryptCode(r.code_cipher)},${labelUrl(r.token)}`);
    return new Response(`label,serial,code,qr\n${lines.join("\n")}\n`, { headers: headers(`${batch.batch_code}.csv`, "text/csv") });
  }

  const { bytes } = await labelSheet(
    rows.map((r) => ({ serial: r.serial, token: r.token, code: decryptCode(r.code_cipher), product: r.name, size: r.size })),
    { batch: batch.batch_code, product: batch.name, first, total: batch.generated_quantity },
  );
  const last = first + rows.length - 1;
  return new Response(new Uint8Array(bytes), { headers: headers(`${batch.batch_code} labels ${first}-${last}.pdf`, "application/pdf") });
}
