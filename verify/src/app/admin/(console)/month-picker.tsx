"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { ChevronDown } from "lucide-react";

export function MonthPicker({ value, months }: { value: string; months: { key: string; label: string }[] }) {
  const router = useRouter();
  const [busy, start] = useTransition();
  return (
    <div className={`relative ${busy ? "opacity-60" : ""}`}>
      <select value={value} aria-label="Month" onChange={(e) => start(() => router.push(`/admin?month=${e.target.value}`))}
        className="h-10 appearance-none rounded-full bg-gold-deep pl-4 pr-9 text-[15px] font-medium">
        {months.map((m) => <option key={m.key} value={m.key}>{m.label}</option>)}
      </select>
      <ChevronDown size={16} className="pointer-events-none absolute right-3.5 top-3" aria-hidden />
    </div>
  );
}
