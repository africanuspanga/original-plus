import { checkCode, clientIp } from "@/lib/check";
import { isToken } from "@/lib/codes";
import { digitsOnly, isTzMobile, MAX_CODE_LENGTH, MAX_PLACE, REGIONS } from "@/lib/format";

const text = (value: unknown, max: number) =>
  typeof value === "string" ? value.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max) || null : null;

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return Response.json({ error: "bad_request" }, { status: 400 });

  const code = digitsOnly(body.code);
  if (code.length < 8 || code.length > MAX_CODE_LENGTH) return Response.json({ error: "code" }, { status: 400 });

  const phone = text(body.phone, 20);
  if (phone && !isTzMobile(phone)) return Response.json({ error: "phone" }, { status: 400 });

  const region = text(body.region, 40);
  try {
    const outcome = await checkCode({
      code,
      token: typeof body.token === "string" && isToken(body.token) ? body.token : null,
      phone,
      region: region && (REGIONS as readonly string[]).includes(region) ? region : null,
      place: text(body.place, MAX_PLACE),
      ip: clientIp(request.headers),
    });
    return Response.json(outcome);
  } catch (err) {
    console.error("[check]", err);
    return Response.json({ error: "server" }, { status: 500 });
  }
}
