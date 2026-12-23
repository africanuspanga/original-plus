import type { Metadata } from "next";
import Link from "next/link";
import { ProductPhoto } from "@/components/product-photo";
import { TrendChart } from "@/components/admin/trend-chart";
import { BarRow, Card, Change, Empty, PageTitle } from "@/components/admin/ui";
import { formatNumber } from "@/lib/format";
import { requireAdmin } from "@/lib/session";
import { smsCredit } from "@/lib/sms";
import { change, report, rollingRange, type Period } from "@/lib/stats";
import { Suspense } from "react";

export const metadata: Metadata = { title: "Insight" };

const PERIODS: Record<Period, { tab: string; now: string; before: string }> = {
  week: { tab: "Week", now: "Last 7 days", before: "the 7 days before" },
  month: { tab: "Month", now: "Last 30 days", before: "the 30 days before" },
  year: { tab: "Year", now: "Last 12 months", before: "the 12 months before" },
};

async function Credit() {
  const credit = await smsCredit();
  return <>{credit === null ? "Not connected" : formatNumber(credit)}</>;
}

export default async function InsightPage({ searchParams }: PageProps<"/admin/insight">) {
  await requireAdmin();
  const query = (await searchParams).period;
  const period: Period = query === "week" || query === "year" ? query : "month";
  const words = PERIODS[period];
  const range = rollingRange(period);
  const { totals, previous, series, previousSeries, products, regions } = await report(range);
  const parts = [
    { name: "Genuine", value: totals.genuine, color: "bg-good" },
    { name: "Used, copied or not released", value: totals.warning, color: "bg-warn" },
    { name: "Fake or wrong code", value: totals.invalid, color: "bg-bad" },
  ];
  const topProduct = Math.max(...products.map((p) => p.scans), 0);
  const topRegion = Math.max(...regions.map((r) => r.checks), 0);

  return (
    <div className="mx-auto max-w-[1240px] px-5 pt-6 lg:px-8">
      <PageTitle title="Insight">
        <nav aria-label="Period" className="grid w-full grid-cols-3 rounded-xl bg-[#ebebe9] p-1 sm:w-80">
          {(Object.keys(PERIODS) as Period[]).map((p) => (
            <Link key={p} href={`/admin/insight?period=${p}`} aria-current={p === period ? "page" : undefined}
              className={`flex h-9 items-center justify-center rounded-lg text-[15px] ${p === period ? "bg-white font-medium shadow-[0_1px_2px_rgb(0_0_0/0.08)]" : "text-soft"}`}>
              {PERIODS[p].tab}
            </Link>
          ))}
        </nav>
      </PageTitle>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <Card className="p-5">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-1">
            <div>
              <h2 className="text-[15px] text-soft">Scans, {words.now.toLowerCase()}</h2>
              <p className="mt-1 text-[40px] font-semibold leading-none tracking-[-0.02em]">{formatNumber(totals.scans)}</p>
            </div>
            <p className="text-[14px]"><Change percent={change(totals.scans, previous.scans)} against={words.before} /></p>
          </div>
          <TrendChart partial now={series} before={previous.scans > 0 ? previousSeries : undefined} bucket={range.bucket} nowLabel={words.now} beforeLabel={words.before} />
        </Card>

        <Card className="p-5">
          <h2 className="font-semibold">What the codes said</h2>
          {totals.checks === 0 ? <Empty title="No codes checked yet" /> : (
            <>
              <div className="mt-5 flex h-3 gap-0.5 overflow-hidden rounded-full" aria-hidden>
                {parts.filter((p) => p.value > 0).map((p) => <div key={p.name} className={p.color} style={{ flexGrow: p.value, flexBasis: 0 }} />)}
              </div>
              <dl className="mt-4 divide-y divide-line">
                {parts.map((p) => (
                  <div key={p.name} className="flex items-center gap-3 py-3 text-[15px]">
                    <dt className="flex flex-1 items-center gap-2.5"><i className={`size-2.5 rounded-full ${p.color}`} aria-hidden />{p.name}</dt>
                    <dd className="num text-mute">{Math.round((p.value / totals.checks) * 100)}%</dd>
                    <dd className="num w-14 text-right font-medium">{formatNumber(p.value)}</dd>
                  </div>
                ))}
              </dl>
            </>
          )}
          <dl className="mt-2 grid grid-cols-2 border-t border-line pt-4">
            <div><dt className="text-[14px] text-soft">SMS sent</dt><dd className="mt-0.5 text-[22px] font-semibold">{formatNumber(totals.sms)}</dd></div>
            <div><dt className="text-[14px] text-soft">SMS credit left</dt><dd className="mt-0.5 text-[22px] font-semibold"><Suspense fallback={<span className="text-mute">Checking</span>}><Credit /></Suspense></dd></div>
          </dl>
        </Card>

        <Card className="p-5">
          <h2 className="mb-2 font-semibold">Scans by product</h2>
          {products.map((p) => (
            <BarRow key={p.id} name={p.name} value={p.scans} max={topProduct}
              lead={<ProductPhoto src={p.image} alt="" size={80} className="size-10 rounded-lg" />}
              note={p.flagged > 0 && <span className="num text-[13px] text-bad-ink">{formatNumber(p.flagged)} with problems</span>} />
          ))}
        </Card>

        <Card className="p-5">
          <h2 className="mb-2 font-semibold">Where they bought it</h2>
          {regions.length === 0
            ? <Empty title="No places yet">Customers can choose their region when they check a code.</Empty>
            : regions.map((r) => (
              <BarRow key={r.region} name={r.region} value={r.checks} max={topRegion}
                note={r.flagged > 0 && <span className="num text-[13px] text-bad-ink">{formatNumber(r.flagged)} with problems</span>} />
            ))}
        </Card>
      </div>
    </div>
  );
}
