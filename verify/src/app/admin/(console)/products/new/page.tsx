import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { ProductForm } from "@/components/admin/forms";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Add product" };

export default async function NewProductPage() {
  await requireAdmin();
  return (
    <>
      <div className="bg-gold pb-12">
        <div className="mx-auto flex h-[72px] max-w-xl items-center gap-3 px-5">
          <Link href="/admin/products" aria-label="Back to products" className="grid size-10 place-items-center rounded-full bg-gold-deep"><ChevronLeft size={20} strokeWidth={1.75} aria-hidden /></Link>
          <h1 className="text-xl font-semibold">Add product</h1>
        </div>
      </div>
      <div className="-mt-8 rounded-t-3xl bg-page pt-6">
        <div className="mx-auto max-w-xl px-5"><ProductForm /></div>
      </div>
    </>
  );
}
