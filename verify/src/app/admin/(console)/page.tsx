import Image from "next/image";
import Link from "next/link";
import { Bell } from "lucide-react";
import logo from "../../../../public/logo-ink.png";
import { ProductPhoto } from "@/components/product-photo";
import { TrendChart } from "@/components/admin/trend-chart";
import { Card, Change, Empty } from "@/components/admin/ui";
import { db } from "@/lib/db";
import { formatNumber } from "@/lib/format";
import { requireAdmin } from "@/lib/session";
import { change, monthRange, monthsWithData, report } from "@/lib/stats";
import { ActivityList, latestChecks } from "./activity-list";
import { MonthPicker } from "./month-picker";

const monthName = (key: string, long = true) =>
  new Date(`${key}-01T00:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: long ? "numeric" : undefined, timeZone: "UTC" });

export default async function HomePage({ searchParams }: PageProps<"/admin">) {
  await requireAdmin();
  const { month } = await searchParams;
  const range = monthRange(typeof month === "string" ? month : undefined);
  const [data, months, latest, [{ alerts, live }]] = await Promise.all([
    report(range),
    monthsWithData(),
    latestChecks(6),
    db()`select (select count(*)::int from originalplus.alerts where status = 'OPEN') as alerts,
                (select count(*)::int from originalplus.units where status = 'ACTIVE') as live`,
  ]);
  const { totals, previous } = data;
  const [year, m] = range.key.split("-").map(Number);
  const before = new Date(Date.UTC(year, m - 2, 1)).toISOString().slice(0, 7);
  const against = range.current ? `1 to ${range.days} ${monthName(before, false)}` : monthName(before, false);
  const problems = totals.warning + totals.invalid;
  const stats = [
    { label: "Codes checked", value: totals.checks, note: totals.scans ? `${Math.min(100, Math.round((totals.checks / totals.scans) * 100))}% of scans` : "No scans yet" },
    { label: "Genuine", value: totals.genuine, note: totals.checks ? `${Math.round((totals.genuine / totals.checks) * 100)}% of checks` : "No checks yet" },
    { label: "Problems", value: problems, note: totals.checks ? `${Math.round((problems / totals.checks) * 100)}% of checks` : "No checks yet" },
  ];

  return (
    <>
      <div className="bg-gold pb-14">
        <div className="mx-auto max-w-[1240px] px-5 lg:px-8">
          <div className="flex h-[72px] items-center justify-between lg:justify-start lg:gap-3">
            <Image src={logo} alt="Original Plus" className="h-9 w-auto lg:hidden" />
            <h1 className="hidden flex-1 text-[26px] font-semibold tracking-[-0.01em] lg:block">Home</h1>
            <MonthPicker value={range.key} months={months.map((key) => ({ key, label: monthName(key) }))} />
            <Link href="/admin/alerts" aria-label={`${alerts} open alerts`} className="relative grid size-10 place-items-center rounded-full bg-gold-deep">
              <Bell size={18} strokeWidth={1.75} aria-hidden />
              {alerts > 0 && <i className="absolute right-2.5 top-2.5 size-2.5 rounded-full border-2 border-gold-deep bg-bad" />}
            </Link>
          </div>
          <div className="gap-10 lg:flex lg:items-end lg:justify-between">
            <div className="pt-5 text-center lg:pt-4 lg:text-left">
              <p className="text-[15px]">Scans in {monthName(range.key, false)}</p>
              <p className="mt-1 text-[64px] font-semibold leading-none tracking-[-0.03em]">{formatNumber(totals.scans)}</p>
              <p className="mt-3 text-[15px]"><Change percent={change(totals.scans, previous.scans)} against={against} onGold /></p>
            </div>
            <dl className="mt-7 grid grid-cols-3 divide-x divide-ink/15 rounded-2xl bg-gold-deep py-4 lg:mt-0 lg:min-w-[540px]">
              {stats.map((s) => (
                <div key={s.label} className="px-2 text-center">
                  <dt className="text-[13px]">{s.label}</dt>
                  <dd className="mt-1 text-[26px] font-semibold leading-tight">{formatNumber(s.value)}</dd>
                  <dd className="num mt-0.5 text-[13px]">{s.note}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </div>

      <div className="-mt-8 rounded-t-3xl bg-page pt-5">
        <div className="mx-auto grid max-w-[1240px] grid-cols-1 gap-5 px-5 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] lg:px-8">
          <Card className="p-5">
            <div className="mb-4 flex items-baseline justify-between">
              <h2 className="font-semibold">Scans each day</h2>
              <p className="num text-[14px] text-soft">{formatNumber(live)} labels live</p>
            </div>
            <TrendChart tall partial={range.current} now={data.series} bucket="day" nowLabel={monthName(range.key)} slots={new Date(Date.UTC(year, m, 0)).getUTCDate()} />
          </Card>

          <Card className="flex flex-col">
            <div className="flex items-baseline justify-between px-5 pb-1 pt-5">
              <h2 className="font-semibold">Latest checks</h2>
              <Link href="/admin/activity" className="text-[14px] text-soft underline-offset-4 hover:underline">View all</Link>
            </div>
            {latest.length ? <ActivityList rows={latest.slice(0, 5)} /> : <Empty title="No checks yet">They show up here the moment a customer enters a code.</Empty>}
          </Card>

          <section className="lg:col-span-2">
            <div className="mb-3 mt-2 flex items-baseline justify-between">
              <h2 className="font-semibold">Products</h2>
              <Link href="/admin/products" className="text-[14px] text-soft underline-offset-4 hover:underline">View all</Link>
            </div>
            <div className="-mx-5 flex snap-x gap-3 overflow-x-auto px-5 pb-1 lg:mx-0 lg:grid lg:grid-cols-5 lg:px-0">
              {data.products.slice(0, 5).map((p) => (
                <Link key={p.id} href={`/admin/products/${p.id}`} className="w-44 shrink-0 snap-start rounded-2xl border border-line bg-white p-4 transition-colors hover:border-black/25 lg:w-auto">
                  <ProductPhoto src={p.image} alt="" size={192} className="mx-auto size-24" />
                  <p className="mt-3 line-clamp-2 min-h-10 text-[14px] leading-5">{p.name}</p>
                  <p className="mt-1 text-[22px] font-semibold leading-tight">{formatNumber(p.scans)}</p>
                  <p className="num mt-0.5 text-[13px] text-mute">{p.flagged ? `${formatNumber(p.flagged)} with problems` : "scans, no problems"}</p>
                </Link>
              ))}
            </div>
          </section>
        </div>
      </div>
    </>
  );
}
