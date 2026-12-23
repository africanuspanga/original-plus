import { ProductPhoto } from "@/components/product-photo";
import { ResultStatus } from "@/components/admin/ui";
import { db } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import type { CheckResult } from "@/lib/messages";

export interface CheckRow {
  id: string; result: CheckResult; created_at: Date; phone_last4: string | null; region: string | null; place: string | null;
  serial: string | null; name: string | null; image: string | null;
}

export const FILTERS: Record<string, CheckResult[] | null> = {
  all: null,
  genuine: ["GENUINE"],
  warnings: ["ALREADY_USED", "COPIED", "NOT_ACTIVE", "RECALLED"],
  fake: ["UNKNOWN_LABEL", "UNKNOWN_CODE", "WRONG_CODE", "CANCELLED"],
};

export async function latestChecks(limit: number, filter = "all", before?: number): Promise<CheckRow[]> {
  const sql = db();
  const results = FILTERS[filter] ?? null;
  return sql<CheckRow[]>`
    select c.id, c.result, c.created_at, c.phone_last4, c.region, c.place, u.serial, p.name, p.image_url as image
      from originalplus.checks c
      left join originalplus.units u on u.id = c.unit_id
      left join originalplus.products p on p.id = c.product_id
     where true ${results ? sql`and c.result in ${sql(results)}` : sql``} ${before ? sql`and c.id < ${before}` : sql``}
     order by c.id desc limit ${limit}`;
}

export function ActivityList({ rows }: { rows: CheckRow[] }) {
  return (
    <ul className="divide-y divide-line">
      {rows.map((r) => {
        const where = [r.place, r.region].filter(Boolean).join(", ");
        return (
          <li key={r.id} className="flex items-center gap-3 px-5 py-3.5">
            <ProductPhoto src={r.image} alt="" size={88} className="size-11 rounded-lg" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[15px] font-medium">{r.name ?? "Unknown product"}</p>
              <p className="num mt-0.5 text-[13px] leading-[1.4] text-mute">
                {[formatDateTime(r.created_at.toISOString()), r.phone_last4 && `phone ending ${r.phone_last4}`, where].filter(Boolean).join(", ")}
              </p>
            </div>
            <ResultStatus result={r.result} />
          </li>
        );
      })}
    </ul>
  );
}
