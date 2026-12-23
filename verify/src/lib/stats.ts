import "server-only";
import { db } from "./db";

export interface Totals { scans: number; visitors: number; sms: number; checks: number; genuine: number; warning: number; invalid: number }
export interface Point { date: string; scans: number; checks: number }
export interface ProductRow { id: string; name: string; size: string | null; image: string | null; scans: number; checks: number; flagged: number }
export interface RegionRow { region: string; checks: number; flagged: number }

// East Africa Time has no daylight saving, so a fixed offset is exact.
const EAT = 3 * 3600_000;
const DAY = 86400_000;

/** Midnight in Dar es Salaam on the given calendar day, as a real instant. */
const eat = (year: number, month: number, day: number) => new Date(Date.UTC(year, month, day) - EAT);
const inEat = (d: Date) => {
  const s = new Date(d.getTime() + EAT);
  return { y: s.getUTCFullYear(), m: s.getUTCMonth(), d: s.getUTCDate() };
};

export type Period = "week" | "month" | "year";

export interface Range { from: Date; to: Date; prevFrom: Date; prevTo: Date; bucket: "day" | "month" }

/** Rolling windows that end tonight, each beside the window just before it. */
export function rollingRange(period: Period, now = new Date()): Range {
  const { y, m, d } = inEat(now);
  if (period === "year") {
    return { from: eat(y, m - 11, 1), to: eat(y, m + 1, 1), prevFrom: eat(y, m - 23, 1), prevTo: eat(y, m - 11, 1), bucket: "month" };
  }
  const days = period === "week" ? 7 : 30;
  const to = eat(y, m, d + 1);
  const from = new Date(to.getTime() - days * DAY);
  return { from, to, prevFrom: new Date(from.getTime() - days * DAY), prevTo: from, bucket: "day" };
}

/**
 * One calendar month against the month before. While a month is still running
 * it is compared with the same number of days, or every month would look like a
 * collapse until its last day.
 */
export function monthRange(key: string | undefined, now = new Date()): Range & { key: string; current: boolean; days: number } {
  const today = inEat(now);
  const match = key?.match(/^(\d{4})-(0[1-9]|1[0-2])$/);
  let y = match ? Number(match[1]) : today.y;
  let m = match ? Number(match[2]) - 1 : today.m;
  if (eat(y, m, 1) > now) { y = today.y; m = today.m; }
  const current = y === today.y && m === today.m;
  const from = eat(y, m, 1);
  const end = eat(y, m + 1, 1);
  const to = current ? eat(y, m, today.d + 1) : end;
  const prevFrom = eat(y, m - 1, 1);
  const prevTo = current ? new Date(Math.min(prevFrom.getTime() + (to.getTime() - from.getTime()), from.getTime())) : from;
  return {
    from, to, prevFrom, prevTo, bucket: "day", current,
    days: Math.round((to.getTime() - from.getTime()) / DAY),
    key: `${y}-${String(m + 1).padStart(2, "0")}`,
  };
}

export async function report(r: Range) {
  const [row] = await db()`
    select originalplus.totals(${r.from}, ${r.to})              as totals,
           originalplus.totals(${r.prevFrom}, ${r.prevTo})      as previous,
           originalplus.series(${r.from}, ${r.to}, ${r.bucket}) as series,
           originalplus.series(${r.prevFrom}, ${r.prevTo}, ${r.bucket}) as previous_series,
           originalplus.by_product(${r.from}, ${r.to})          as products,
           originalplus.by_region(${r.from}, ${r.to})           as regions`;
  return {
    totals: row.totals as Totals,
    previous: row.previous as Totals,
    series: row.series as Point[],
    previousSeries: row.previous_series as Point[],
    products: row.products as ProductRow[],
    regions: row.regions as RegionRow[],
  };
}

/** Months worth offering in the picker: from the first scan to now. */
export async function monthsWithData(now = new Date()): Promise<string[]> {
  const [row] = await db()`select min(created_at) as first from originalplus.scans`;
  const start = inEat(row.first ?? now);
  const end = inEat(now);
  const keys: string[] = [];
  for (let y = end.y, m = end.m; y > start.y || (y === start.y && m >= start.m); m--) {
    if (m < 0) { m = 11; y--; if (y < start.y || (y === start.y && m < start.m)) break; }
    keys.push(`${y}-${String(m + 1).padStart(2, "0")}`);
    if (keys.length === 24) break;
  }
  return keys;
}

export function change(now: number, before: number): number | null {
  return before > 0 ? Math.round(((now - before) / before) * 100) : null;
}
