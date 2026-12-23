import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CheckScreen, type UnitInfo } from "@/components/check-screen";
import { isToken } from "@/lib/codes";
import { db } from "@/lib/db";
import { CODE_LENGTH } from "@/lib/format";

export const metadata: Metadata = { robots: { index: false } };

/**
 * Where the QR on a label lands. It names the product the label claims to be
 * and asks for the hidden code. It never says "genuine": anyone can photograph
 * a QR code, so the scan by itself proves nothing.
 */
export default async function LabelPage({ params }: PageProps<"/[token]">) {
  const { token } = await params;
  if (!isToken(token)) notFound();

  const [row] = await db()<(UnitInfo & { codeLength: number })[]>`
    select u.token, u.serial, p.name, p.size, p.image_url as image, b.code_length as "codeLength"
      from originalplus.units u
      join originalplus.products p on p.id = u.product_id
      join originalplus.batches b on b.id = u.batch_id
     where u.token = ${token}`;

  if (!row) return <CheckScreen unit={null} codeLength={CODE_LENGTH} fakeToken={token} />;
  const { codeLength, ...unit } = row;
  return <CheckScreen unit={{ ...unit }} codeLength={codeLength} />;
}
