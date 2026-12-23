import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";
import { ProductPhoto } from "@/components/product-photo";
import { buttonClass, Card, Empty, PageTitle } from "@/components/admin/ui";
import { db } from "@/lib/db";
import { formatNumber } from "@/lib/format";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Products" };

export default async function ProductsPage() {
  await requireAdmin();
  const products = await db()`
    select p.id, p.name, p.sku, p.size, p.image_url as image,
           (select count(*)::int from originalplus.units u where u.product_id = p.id and u.status = 'ACTIVE') as live,
           (select count(*)::int from originalplus.scans s where s.product_id = p.id) as scans
      from originalplus.products p where p.is_active order by p.created_at, p.name`;
  return (
    <div className="mx-auto max-w-[1240px] px-5 pt-6 lg:px-8">
      <PageTitle title="Products">
        <Link href="/admin/products/new" className={buttonClass()}><Plus size={18} strokeWidth={1.75} aria-hidden /> Add product</Link>
      </PageTitle>
      {products.length === 0 ? <Card><Empty title="No products yet">Add a product first, then make its labels.</Empty></Card> : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {products.map((p) => (
            <Link key={p.id} href={`/admin/products/${p.id}`} className="flex gap-4 rounded-2xl border border-line bg-white p-4 transition-colors hover:border-black/25">
              <ProductPhoto src={p.image} alt="" size={208} className="size-26" />
              <div className="flex min-w-0 flex-1 flex-col">
                <p className="font-medium leading-snug">{p.name}</p>
                <p className="mt-0.5 text-[14px] text-soft">{[p.size, p.sku].filter(Boolean).join(", ")}</p>
                <dl className="mt-auto flex flex-wrap gap-x-5 whitespace-nowrap pt-3 text-[14px]">
                  <div className="flex items-baseline gap-1.5"><dd className="num font-semibold">{formatNumber(p.live)}</dd><dt className="text-soft">live labels</dt></div>
                  <div className="flex items-baseline gap-1.5"><dd className="num font-semibold">{formatNumber(p.scans)}</dd><dt className="text-soft">scans</dt></div>
                </dl>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
