import Link from "next/link";
import { BrandBar } from "@/components/brand-bar";

export default function NotFound() {
  return (
    <main className="mx-auto max-w-md px-5 pb-16">
      <BrandBar />
      <h1 className="mt-16 text-2xl font-semibold">Ukurasa huu haupo</h1>
      <p className="mt-2 text-soft">Angalia QR code kwenye lebo na uscan tena, au andika namba ya siri mwenyewe.</p>
      <Link href="/" className="mt-6 inline-flex h-12 items-center rounded-xl bg-gold px-5 font-medium hover:bg-gold-press">
        Andika namba
      </Link>
    </main>
  );
}
