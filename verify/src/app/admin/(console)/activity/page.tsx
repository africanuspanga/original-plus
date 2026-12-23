import type { Metadata } from "next";
import Link from "next/link";
import { buttonClass, Card, Empty, PageTitle } from "@/components/admin/ui";
import { requireAdmin } from "@/lib/session";
import { ActivityList, FILTERS, latestChecks } from "../activity-list";

export const metadata: Metadata = { title: "Activity" };

const NAMES: Record<string, string> = { all: "All", genuine: "Genuine", warnings: "Warnings", fake: "Fake or wrong" };
const SIZE = 40;

export default async function ActivityPage({ searchParams }: PageProps<"/admin/activity">) {
  await requireAdmin();
  const q = await searchParams;
  const show = typeof q.show === "string" && q.show in FILTERS ? q.show : "all";
  const before = Number(q.before) || undefined;
  const rows = await latestChecks(SIZE + 1, show, before);
  const page = rows.slice(0, SIZE);

  return (
    <div className="mx-auto max-w-[880px] px-5 pt-6 lg:px-8">
      <PageTitle title="Activity" note="Every code a customer has checked, newest first" />
      <nav aria-label="Filter" className="-mx-5 mb-4 flex gap-2 overflow-x-auto px-5">
        {Object.keys(FILTERS).map((f) => (
          <Link key={f} href={`/admin/activity?show=${f}`} aria-current={f === show ? "page" : undefined}
            className={`flex h-10 shrink-0 items-center rounded-[10px] px-4 text-[15px] ${f === show ? "bg-ink font-medium text-white" : "border border-line bg-white text-soft hover:bg-raised"}`}>
            {NAMES[f]}
          </Link>
        ))}
      </nav>
      <Card>{page.length ? <ActivityList rows={page} /> : <Empty title="Nothing here yet" />}</Card>
      <div className="mt-4 flex gap-3">
        {before && <Link href={`/admin/activity?show=${show}`} className={buttonClass("line")}>Newest</Link>}
        {rows.length > SIZE && <Link href={`/admin/activity?show=${show}&before=${page[SIZE - 1].id}`} className={buttonClass("line")}>Older</Link>}
      </div>
    </div>
  );
}
