import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { House, ScanLine } from "lucide-react";
import mark from "../../../../public/logo-mark.png";
import photo from "../../../../public/photo-login.jpg";
import { LoginForm } from "@/components/admin/forms";
import { SHOP_URL } from "@/lib/brand";
import { getAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage() {
  if (await getAdmin()) redirect("/admin");
  const link = "flex items-center gap-2 text-[14px] text-soft transition-colors hover:text-ink";
  return (
    <main lang="en" className="flex min-h-dvh flex-col bg-white lg:grid lg:grid-cols-[1fr_minmax(440px,42%)]">
      <div className="relative h-[34dvh] min-h-56 lg:h-auto">
        <Image src={photo} alt="" fill sizes="(min-width: 1024px) 58vw, 100vw" loading="eager" placeholder="blur" className="object-cover object-[60%_0%] lg:object-[60%_35%]" />
      </div>
      <div className="relative -mt-7 flex flex-1 flex-col rounded-t-3xl bg-white px-6 pb-8 pt-9 lg:mt-0 lg:rounded-none lg:px-14 lg:py-10">
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col lg:justify-center">
          <div className="flex items-center gap-2.5">
            <Image src={mark} alt="" className="h-10 w-auto" loading="eager" />
            <span className="text-[17px] font-semibold">Original Plus</span>
          </div>
          <h1 className="mt-8 text-[30px] font-semibold leading-tight tracking-[-0.01em]">Owner dashboard</h1>
          <p className="mb-7 mt-1.5 text-[15px] text-soft">See who is scanning, and manage your labels</p>
          <LoginForm />
          <nav className="mt-8 flex items-center justify-between border-t border-line pt-5">
            <a href={SHOP_URL} className={link}><House size={16} strokeWidth={1.75} aria-hidden /> Homepage</a>
            <Link href="/" className={link}><ScanLine size={16} strokeWidth={1.75} aria-hidden /> Check a product</Link>
          </nav>
        </div>
      </div>
    </main>
  );
}
