import { TONE, RESULT_LABEL, type CheckResult } from "@/lib/messages";

export const inputClass =
  "h-11 w-full rounded-[10px] border border-black/20 bg-white px-3 text-[15px] placeholder:text-black/35 focus:border-ink focus:outline-none focus:ring-1 focus:ring-ink";
export const labelClass = "mb-1.5 block text-[14px] font-medium";

const BUTTON = {
  gold: "bg-gold text-ink hover:bg-gold-press",
  ink: "bg-ink text-white hover:bg-black",
  line: "border border-black/15 bg-white text-ink hover:bg-raised",
  danger: "border border-black/15 bg-white text-bad-ink hover:bg-bad-wash",
} as const;

export const buttonClass = (kind: keyof typeof BUTTON = "gold") =>
  `inline-flex h-11 items-center justify-center gap-2 whitespace-nowrap rounded-[10px] px-4 text-[15px] font-medium transition-[background-color,transform] active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 ${BUTTON[kind]}`;

export function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <section className={`rounded-2xl border border-line bg-white ${className}`}>{children}</section>;
}

export function PageTitle({ title, note, children }: { title: string; note?: string; children?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
      <div>
        <h1 className="text-[26px] font-semibold leading-tight tracking-[-0.01em]">{title}</h1>
        {note && <p className="mt-1 text-[15px] text-soft">{note}</p>}
      </div>
      {children}
    </div>
  );
}

const TONE_CLASS = {
  good: { text: "text-good-ink", dot: "bg-good" },
  warn: { text: "text-warn-ink", dot: "bg-warn" },
  bad: { text: "text-bad-ink", dot: "bg-bad" },
  none: { text: "text-soft", dot: "bg-black/30" },
} as const;

export function Status({ tone, children }: { tone: keyof typeof TONE_CLASS; children: React.ReactNode }) {
  const t = TONE_CLASS[tone];
  return (
    <span className={`inline-flex items-center gap-2 whitespace-nowrap text-[14px] ${t.text}`}>
      <i className={`size-2 rounded-full ${t.dot}`} aria-hidden />{children}
    </span>
  );
}

export const ResultStatus = ({ result }: { result: CheckResult }) => <Status tone={TONE[result]}>{RESULT_LABEL[result]}</Status>;

export const BATCH_STATUS: Record<string, { label: string; tone: keyof typeof TONE_CLASS }> = {
  DRAFT: { label: "Making labels", tone: "none" },
  READY: { label: "Ready to print", tone: "warn" },
  ACTIVE: { label: "Live", tone: "good" },
  RECALLED: { label: "Recalled", tone: "bad" },
};

export function Change({ percent, against, onGold }: { percent: number | null; against: string; onGold?: boolean }) {
  if (percent === null) return <span className={onGold ? "text-ink" : "text-mute"}>No earlier scans to compare with</span>;
  const word = percent === 0 ? "Same as" : `${percent > 0 ? "+" : ""}${percent}% vs`;
  return <span className={`num ${onGold ? "text-ink" : percent < 0 ? "text-bad-ink" : "text-good-ink"}`}>{word} {against}</span>;
}

export function Empty({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="px-6 py-12 text-center">
      <p className="font-medium">{title}</p>
      {children && <div className="mx-auto mt-1 max-w-sm text-[15px] text-soft">{children}</div>}
    </div>
  );
}

/** A named amount with a bar that shows its share of the largest one. */
export function BarRow({ name, value, max, lead, note }: { name: string; value: number; max: number; lead?: React.ReactNode; note?: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 py-2.5">
      {lead}
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-3 text-[15px]">
          <span className="truncate">{name}</span>
          <span className="flex shrink-0 items-baseline gap-2">{note}<span className="num font-medium">{value.toLocaleString("en-US")}</span></span>
        </div>
        <div className="mt-1.5 h-1.5 rounded-full bg-raised">
          <div className="h-full rounded-full bg-gold" style={{ width: `${max > 0 ? Math.max((value / max) * 100, value > 0 ? 2 : 0) : 0}%` }} />
        </div>
      </div>
    </div>
  );
}
