import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, Download } from "lucide-react";
import { ActivateForm, BatchButton, MakeLabels } from "@/components/admin/forms";
import { BATCH_STATUS, buttonClass, Card, Status } from "@/components/admin/ui";
import { db } from "@/lib/db";
import { formatDate, formatNumber } from "@/lib/format";
import { PER_FILE } from "@/lib/label-sheet";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Labels" };

export default async function BatchPage({ params }: PageProps<"/admin/batches/[id]">) {
  await requireAdmin();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const sql = db();
  const [b] = await sql`
    select b.*, p.name, p.size, p.id as product_id,
           count(u.id) filter (where u.status = 'PRINTED')::int as waiting,
           count(u.id) filter (where u.status = 'ACTIVE')::int as live,
           count(u.id) filter (where u.status = 'CANCELLED')::int as cancelled,
           count(u.id) filter (where u.check_count > 0)::int as checked
      from originalplus.batches b
      join originalplus.products p on p.id = b.product_id
      left join originalplus.units u on u.batch_id = b.id
     where b.id = ${id} group by b.id, p.id`;
  if (!b) notFound();

  const made = b.generated_quantity as number;
  const ready = made >= b.planned_quantity;
  const files = Math.ceil(made / PER_FILE);
  const facts: [string, number][] = [["Made", made], ["Live", b.live], ["Checked by customers", b.checked], ["Cancelled", b.cancelled]];

  return (
    <div className="mx-auto max-w-[880px] px-5 pt-6 lg:px-8">
      <Link href={`/admin/products/${b.product_id}`} className="inline-flex items-center gap-1 text-[14px] text-soft hover:text-ink"><ChevronLeft size={16} aria-hidden /> {b.name}</Link>
      <div className="mb-5 mt-3 flex flex-wrap items-center gap-x-4 gap-y-1">
        <h1 className="num text-[26px] font-semibold tracking-[-0.01em]">{b.batch_code}</h1>
        <Status tone={BATCH_STATUS[b.status].tone}>{BATCH_STATUS[b.status].label}</Status>
        {b.expires_at && <p className="text-[14px] text-soft">Expires {formatDate(b.expires_at.toISOString())}</p>}
      </div>

      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-line bg-line sm:grid-cols-4">
        {facts.map(([k, v]) => (
          <div key={k} className="bg-white px-5 py-4"><dt className="text-[14px] text-soft">{k}</dt><dd className="mt-0.5 text-[24px] font-semibold">{formatNumber(v)}</dd></div>
        ))}
      </dl>

      <Card className="mt-5 divide-y divide-line">
        {!ready && <div className="p-5"><MakeLabels batchId={b.id} made={made} total={b.planned_quantity} /></div>}

        {made > 0 && (
          <div className="p-5">
            <h2 className="font-semibold">Print</h2>
            <p className="mb-4 mt-1 text-[15px] text-soft">
              24 labels on each A4 page. The files show every secret code, so send them only to your printer and delete them afterwards.
            </p>
            <div className="flex flex-wrap gap-2.5">
              {Array.from({ length: Math.min(files, 60) }, (_, i) => (
                <a key={i} href={`/api/admin/batches/${b.id}/labels?part=${i + 1}`} className={`num ${buttonClass(i === 0 ? "gold" : "line")}`} download>
                  <Download size={18} strokeWidth={1.5} aria-hidden /> {formatNumber(i * PER_FILE + 1)} to {formatNumber(Math.min((i + 1) * PER_FILE, made))}
                </a>
              ))}
              <a href={`/api/admin/batches/${b.id}/labels?format=csv`} className={buttonClass("line")} download>
                <Download size={18} strokeWidth={1.5} aria-hidden /> All codes, CSV
              </a>
            </div>
            {files > 60 && <p className="mt-3 text-[14px] text-soft">For a run this large, give the printer the CSV.</p>}
          </div>
        )}

        {ready && b.status !== "RECALLED" && (
          <div className="p-5">
            <h2 className="font-semibold">Activate</h2>
            <p className="mb-4 mt-1 text-[15px] text-soft">
              {b.waiting > 0
                ? `${formatNumber(b.waiting)} labels are waiting. Activate only the ones already on products, before they leave for the shops. Stolen labels then never pass as genuine.`
                : "Every label in this batch has been activated or cancelled."}
            </p>
            <ActivateForm batchId={b.id} waiting={b.waiting} />
          </div>
        )}

        {ready && (b.is_demo || b.status !== "RECALLED") && (
          <div className="flex flex-wrap gap-3 p-5">
            {b.is_demo && <BatchButton batchId={b.id} action="reset_demo">Reset demo</BatchButton>}
            {b.waiting > 0 && b.live > 0 && <BatchButton batchId={b.id} action="cancel_unused">Cancel unused</BatchButton>}
            {b.status !== "RECALLED" && <BatchButton batchId={b.id} action="recall">Recall batch</BatchButton>}
          </div>
        )}
      </Card>
    </div>
  );
}
