"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChartLine, House, LogOut, Package, Plus, ScanLine, ShieldAlert, UserRound } from "lucide-react";
import logo from "../../../public/logo-mark.png";
import { logout } from "@/app/admin/actions";

const NAV = [
  { href: "/admin", label: "Home", Icon: House },
  { href: "/admin/insight", label: "Insight", Icon: ChartLine },
  { href: "/admin/products", label: "Products", Icon: Package },
  { href: "/admin/activity", label: "Activity", Icon: ScanLine },
  { href: "/admin/alerts", label: "Alerts", Icon: ShieldAlert },
];

export function Shell({ children, email, alerts }: { children: React.ReactNode; email: string; alerts: number }) {
  const path = usePathname();
  const on = (href: string) =>
    href === "/admin" ? path === href : path.startsWith(href) || (href === "/admin/products" && path.startsWith("/admin/batches"));
  const badge = alerts > 0 ? <span className="num text-[13px] text-bad-ink">{alerts > 99 ? "99+" : alerts}</span> : null;

  const tab = ({ href, label, Icon }: (typeof NAV)[number]) => (
    <Link key={href} href={href} aria-current={on(href) ? "page" : undefined}
      className={`relative flex flex-1 flex-col items-center gap-1 pt-2.5 text-[12px] ${on(href) ? "font-medium text-ink" : "text-mute"}`}>
      <Icon size={22} strokeWidth={on(href) ? 2 : 1.5} aria-hidden />
      {label}
      {href === "/admin/alerts" && alerts > 0 && <i className="absolute right-[calc(50%-14px)] top-2 size-2.5 rounded-full border-2 border-white bg-bad" />}
    </Link>
  );

  return (
    <div className="min-h-dvh bg-page lg:pl-60">
      <aside className="fixed inset-y-0 left-0 hidden w-60 flex-col border-r border-line bg-white px-3 pb-4 lg:flex">
        <Link href="/admin" className="flex h-[72px] items-center gap-2.5 px-3">
          <Image src={logo} alt="" className="h-8 w-auto" loading="eager" />
          <span className="font-semibold">Original Plus</span>
        </Link>
        <nav className="mt-2 space-y-0.5">
          {NAV.map(({ href, label, Icon }) => (
            <Link key={href} href={href} aria-current={on(href) ? "page" : undefined}
              className={`flex h-10 items-center gap-2.5 rounded-[10px] px-3 text-[15px] transition-colors ${on(href) ? "bg-raised font-medium" : "text-soft hover:bg-raised"}`}>
              <Icon size={18} strokeWidth={1.5} aria-hidden /> <span className="flex-1">{label}</span>
              {href === "/admin/alerts" && badge}
            </Link>
          ))}
        </nav>
        <Link href="/admin/products/new" className="mt-6 flex h-11 items-center justify-center gap-2 rounded-[10px] bg-gold text-[15px] font-medium transition-colors hover:bg-gold-press">
          <Plus size={18} strokeWidth={1.75} aria-hidden /> Add product
        </Link>
        <div className="mt-auto space-y-0.5">
          <Link href="/admin/account" className={`flex h-10 items-center gap-2.5 rounded-[10px] px-3 text-[14px] ${on("/admin/account") ? "bg-raised font-medium" : "text-soft hover:bg-raised"}`}>
            <UserRound size={18} strokeWidth={1.5} className="shrink-0" aria-hidden /> <span className="truncate">{email}</span>
          </Link>
          <form action={logout}>
            <button className="flex h-10 w-full items-center gap-2.5 rounded-[10px] px-3 text-[14px] text-soft hover:bg-raised">
              <LogOut size={18} strokeWidth={1.5} aria-hidden /> Sign out
            </button>
          </form>
        </div>
      </aside>

      <main className="pb-[calc(88px+env(safe-area-inset-bottom))] lg:pb-12">{children}</main>

      <nav className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
        <div className="mx-auto flex h-[68px] max-w-md">
          {tab(NAV[0])}{tab(NAV[1])}
          <div className="flex flex-1 justify-center">
            <Link href="/admin/products/new" aria-label="Add product"
              className="-mt-5 grid size-14 place-items-center rounded-full bg-gold shadow-[0_4px_12px_rgb(0_0_0/0.16)] active:scale-[0.97]">
              <Plus size={26} strokeWidth={1.75} aria-hidden />
            </Link>
          </div>
          {tab(NAV[2])}{tab(NAV[4])}
        </div>
      </nav>
    </div>
  );
}
