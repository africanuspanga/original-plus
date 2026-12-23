import type { Metadata } from "next";
import { logout } from "@/app/admin/actions";
import { PasswordForm, TestSmsForm } from "@/components/admin/forms";
import { buttonClass, Card, PageTitle, Status } from "@/components/admin/ui";
import { db } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Account" };

export default async function AccountPage() {
  const admin = await requireAdmin();
  const sms = await db()`select id, phone_last4, status, response, created_at from originalplus.sms_log order by id desc limit 8`;
  return (
    <div className="mx-auto max-w-[880px] px-5 pt-6 lg:px-8">
      <PageTitle title="Account" note={admin.email}>
        <form action={logout} className="lg:hidden"><button className={buttonClass("line")}>Sign out</button></form>
      </PageTitle>
      <div className="grid items-start gap-5 md:grid-cols-2">
        <Card className="p-5"><h2 className="mb-4 font-semibold">Password</h2><PasswordForm /></Card>
        <Card className="p-5">
          <h2 className="mb-4 font-semibold">SMS</h2>
          <TestSmsForm />
          {sms.length > 0 && (
            <ul className="mt-5 divide-y divide-line border-t border-line">
              {sms.map((m) => (
                <li key={m.id} className="py-3">
                  <div className="flex items-center justify-between gap-3">
                    <span className="num text-[14px]">To number ending {m.phone_last4}</span>
                    <Status tone={m.status === "SENT" ? "good" : m.status === "FAILED" ? "bad" : "none"}>
                      {m.status === "SENT" ? "Sent" : m.status === "FAILED" ? "Failed" : "Not connected"}
                    </Status>
                  </div>
                  <p className="num mt-0.5 text-[13px] text-mute">{formatDateTime(m.created_at.toISOString())}{m.status !== "SENT" && m.response ? `, ${m.response}` : ""}</p>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
