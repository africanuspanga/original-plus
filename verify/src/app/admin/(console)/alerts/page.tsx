import type { Metadata } from "next";
import { resolveAlert } from "@/app/admin/actions";
import { buttonClass, Card, Empty, PageTitle, Status } from "@/components/admin/ui";
import { ProductPhoto } from "@/components/product-photo";
import { db } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Alerts" };

const KIND: Record<string, string> = {
  COPIED_CODE: "Code may be copied",
  GUESSING: "Someone is guessing codes",
  NOT_ACTIVE_USE: "Label used before release",
  CANCELLED_USE: "Cancelled label in the market",
};

export default async function AlertsPage() {
  await requireAdmin();
  const alerts = await db()`
    select a.id, a.kind, a.severity, a.status, a.detail, a.updated_at, u.serial, p.name, p.image_url as image,
           (select string_agg(distinct concat_ws(', ', c.place, c.region), '; ') from originalplus.checks c
             where c.unit_id = a.unit_id and (c.region is not null or c.place is not null)) as places
      from originalplus.alerts a
      join originalplus.units u on u.id = a.unit_id
      join originalplus.products p on p.id = u.product_id
     order by a.status, a.severity, a.updated_at desc limit 100`;

  return (
    <div className="mx-auto max-w-[880px] px-5 pt-6 lg:px-8">
      <PageTitle title="Alerts" note="Labels that look copied, stolen or cancelled" />
      <Card>
        {alerts.length === 0 ? <Empty title="No alerts">You will see one here when a code turns up in too many hands.</Empty> : (
          <ul className="divide-y divide-line">
            {alerts.map((a) => (
              <li key={a.id} className={`flex flex-wrap gap-4 p-5 ${a.status === "RESOLVED" ? "opacity-60" : ""}`}>
                <ProductPhoto src={a.image} alt="" size={112} className="size-14 rounded-lg" />
                <div className="min-w-0 flex-1 basis-56">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                    <h2 className="font-medium">{KIND[a.kind]}</h2>
                    <Status tone={a.status === "RESOLVED" ? "none" : a.severity === "HIGH" ? "bad" : "warn"}>
                      {a.status === "RESOLVED" ? "Resolved" : a.severity === "HIGH" ? "Serious" : "Watch"}
                    </Status>
                  </div>
                  <p className="mt-1 text-[15px] text-soft">{a.detail}</p>
                  <p className="num mt-1 text-[14px] text-mute">{a.name}, {a.serial}, {formatDateTime(a.updated_at.toISOString())}</p>
                  {a.places && <p className="mt-1 text-[14px]">Seen in {a.places}</p>}
                </div>
                {a.status === "OPEN" && (
                  <form action={resolveAlert.bind(null, a.id)}><button className={buttonClass("line")}>Mark resolved</button></form>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
