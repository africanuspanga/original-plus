import type { Metadata } from "next";
import Image from "next/image";
import { redirect } from "next/navigation";
import logo from "../../../../public/logo-ink.png";
import { LoginForm } from "@/components/admin/forms";
import { getAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage() {
  if (await getAdmin()) redirect("/admin");
  return (
    <main lang="en" className="grid min-h-dvh bg-gold lg:grid-cols-[1fr_minmax(420px,40%)]">
      <div className="flex items-center justify-center px-6 pb-10 pt-16 lg:py-0">
        <div>
          <Image src={logo} alt="Original Plus" className="mx-auto h-28 w-auto lg:h-52" priority />
        </div>
      </div>
      <div className="flex items-start rounded-t-3xl bg-white px-6 pb-12 pt-10 lg:items-center lg:rounded-none lg:px-14">
        <div className="mx-auto w-full max-w-sm">
          <h1 className="text-[26px] font-semibold tracking-[-0.01em]">Owner dashboard</h1>
          <p className="mb-7 mt-1 text-[15px] text-soft">See who is scanning, and manage your labels</p>
          <LoginForm />
        </div>
      </div>
    </main>
  );
}
