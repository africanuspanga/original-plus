import { db } from "@/lib/db";

export async function GET(_request: Request, { params }: RouteContext<"/api/photo/[id]">) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return new Response(null, { status: 404 });
  const [photo] = await db()`select mime, bytes from originalplus.photos where id = ${id}`;
  if (!photo) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(photo.bytes), {
    headers: { "Content-Type": photo.mime, "Cache-Control": "public, max-age=31536000, immutable" },
  });
}
