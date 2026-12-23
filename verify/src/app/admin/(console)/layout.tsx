import type { Metadata } from "next";
import { Shell } from "@/components/admin/shell";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: { default: "Dashboard", template: "%s | Original Plus dashboard" }, robots: { index: false } };

export default async function ConsoleLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireAdmin();
  const [{ n }] = await db()`select count(*)::int as n from originalplus.alerts where status = 'OPEN'`;
  return <div lang="en"><Shell email={admin.email} alerts={n}>{children}</Shell></div>;
}
