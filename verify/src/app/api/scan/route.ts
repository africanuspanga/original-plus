import { allow, clientIp } from "@/lib/check";
import { hashIp, isToken } from "@/lib/codes";
import { db } from "@/lib/db";

const device = (ua: string) =>
  /android/i.test(ua) ? "Android" : /iphone|ipad/i.test(ua) ? "iPhone" : /mobile/i.test(ua) ? "Other phone" : "Computer";

/**
 * Counts one phone opening one label. The page calls this after it has loaded,
 * so link previews and search robots are not counted as customers. Reloading
 * the page within half an hour is the same scan.
 */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { token?: unknown } | null;
  const token = body?.token;
  if (typeof token !== "string" || !isToken(token)) return new Response(null, { status: 204 });

  try {
    const visitor = hashIp(`${clientIp(request.headers)}|${request.headers.get("user-agent") ?? ""}`);
    if (!(await allow(`scan:${visitor}`, 60, 3600))) return new Response(null, { status: 204 });

    const sql = db();
    const [unit] = await sql`select id, product_id from originalplus.units where token = ${token}`;
    if (unit) {
      await sql`
        insert into originalplus.scans (unit_id, product_id, visitor, device)
        select ${unit.id}, ${unit.product_id}, ${visitor}, ${device(request.headers.get("user-agent") ?? "")}
         where not exists (select 1 from originalplus.scans where unit_id = ${unit.id} and visitor = ${visitor}
                              and created_at > now() - interval '30 minutes')`;
    } else if (await allow(`fake:${visitor}:${token}`, 1, 1800)) {
      // A label we never printed. No code is needed to know the answer.
      await sql.begin(async (tx) => {
        await tx`insert into originalplus.scans (visitor, device)
                 values (${visitor}, ${device(request.headers.get("user-agent") ?? "")})`;
        await tx`insert into originalplus.checks (channel, result, person) values ('QR', 'UNKNOWN_LABEL', ${visitor})`;
      });
    }
  } catch (err) {
    console.error("[scan]", err);
  }
  return new Response(null, { status: 204 });
}
