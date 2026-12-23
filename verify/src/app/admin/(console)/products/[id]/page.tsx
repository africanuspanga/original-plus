import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { BatchForm, ProductForm } from "@/components/admin/forms";
import { BATCH_STATUS, Card, Empty, Status } from "@/components/admin/ui";
import { ProductPhoto } from "@/components/product-photo";
import { db } from "@/lib/db";
import { formatDate, formatNumber } from "@/lib/format";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Product" };

export default async function ProductPage({ params }: PageProps<"/admin/products/[id]">) {
  await requireAdmin();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const sql = db();
  const [[p], batches] = await Promise.all([
    sql<{ id: string; name: string; sku: string; size: string | null; image: string | null }[]>`
      select id, name, sku, size, image_url as image from originalplus.products where id = ${id}`,
    sql`select b.id, b.batch_code, b.status, b.planned_quantity, b.is_demo, b.created_at,
               (select count(*)::int from originalplus.units u where u.batch_id = b.id and u.status = 'ACTIVE') as live,
               (select count(*)::int from originalplus.units u where u.batch_id = b.id and u.check_count > 0) as checked
          from originalplus.batches b where b.product_id = ${id} order by b.created_at desc`,
  ]);
  if (!p) notFound();

  return (
    <div className="mx-auto max-w-[1240px] px-5 pt-6 lg:px-8">
      <Link href="/admin/products" className="inline-flex items-center gap-1 text-[14px] text-soft hover:text-ink"><ChevronLeft size={16} aria-hidden /> Products</Link>
      <div className="mb-6 mt-3 flex items-center gap-4">
        <ProductPhoto src={p.image} alt="" size={160} className="size-20 rounded-xl" />
        <div>
          <h1 className="text-[24px] font-semibold leading-tight tracking-[-0.01em]">{p.name}</h1>
          <p className="mt-1 text-[15px] text-soft">{[p.size, p.sku].filter(Boolean).join(", ")}</p>
        </div>
      </div>
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="space-y-5">
          <Card className="p-5">
            <h2 className="mb-4 font-semibold">Make new labels</h2>
            <BatchForm productId={p.id} />
          </Card>
          <Card>
            <h2 className="px-5 pb-2 pt-5 font-semibold">Batches</h2>
            {batches.length === 0 ? <Empty title="No labels yet">Every batch you make is kept here.</Empty> : (
              <ul className="divide-y divide-line">
                {batches.map((b) => (
                  <li key={b.id}>
                    <Link href={`/admin/batches/${b.id}`} className="flex items-center gap-4 px-5 py-4 transition-colors hover:bg-raised">
                      <div className="min-w-0 flex-1">
                        <p className="num font-medium">{b.batch_code}</p>
                        <p className="num mt-0.5 text-[14px] text-soft">
                          {formatNumber(b.planned_quantity)} labels, {formatNumber(b.live)} live, {formatNumber(b.checked)} checked
                        </p>
                      </div>
                      <div className="text-right">
                        <Status tone={BATCH_STATUS[b.status].tone}>{b.is_demo ? "Demo" : BATCH_STATUS[b.status].label}</Status>
                        <p className="mt-0.5 text-[13px] text-mute">{formatDate(b.created_at.toISOString())}</p>
                      </div>
                      <ChevronRight size={18} strokeWidth={1.5} className="text-mute" aria-hidden />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
        <Card className="p-5">
          <h2 className="mb-4 font-semibold">Product details</h2>
          <ProductForm product={p} />
        </Card>
      </div>
    </div>
  );
}
