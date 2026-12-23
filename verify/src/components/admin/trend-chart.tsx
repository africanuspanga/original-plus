"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { Point } from "@/lib/stats";

const PAD = { top: 12, right: 8, bottom: 28, left: 48 };

/** Clean axis steps: 1, 2 or 5 times a power of ten, never a fraction of a scan. */
function axis(max: number) {
  const rough = Math.max(max, 4) / 4;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = Math.max(1, [1, 2, 5, 10].map((m) => m * power).find((s) => s >= rough)!);
  const top = Math.ceil(Math.max(max, 1) / step) * step;
  return Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step);
}

/** Curve that never overshoots, so it cannot dip below zero or invent a peak. */
function curve(p: [number, number][]) {
  if (p.length < 2) return p.length ? `M${p[0][0]} ${p[0][1]}` : "";
  const slope = p.slice(1).map((q, i) => (q[1] - p[i][1]) / (q[0] - p[i][0]));
  const m = p.map((_, i) =>
    i === 0 ? slope[0] : i === p.length - 1 ? slope[i - 1] : slope[i - 1] * slope[i] <= 0 ? 0 : (2 * slope[i - 1] * slope[i]) / (slope[i - 1] + slope[i]));
  let d = `M${p[0][0]} ${p[0][1]}`;
  for (let i = 1; i < p.length; i++) {
    const h = (p[i][0] - p[i - 1][0]) / 3;
    d += `C${p[i - 1][0] + h} ${p[i - 1][1] + m[i - 1] * h} ${p[i][0] - h} ${p[i][1] - m[i] * h} ${p[i][0]} ${p[i][1]}`;
  }
  return d;
}

export function TrendChart({ now, before, bucket, nowLabel, beforeLabel, slots, partial, tall }: {
  now: Point[]; before?: Point[]; bucket: "day" | "month"; nowLabel: string; beforeLabel?: string;
  /** Total places on the axis, when the period has not finished yet. */
  slots?: number;
  /** The last point is still being counted, so it is drawn as unfinished. */
  partial?: boolean;
  tall?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  const [hover, setHover] = useState<number | null>(null);
  const title = useId();
  const H = tall && width > 480 ? 372 : 220;

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const watch = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  const n = Math.max(slots ?? 0, now.length, 2);
  const ticks = axis(Math.max(...now.map((p) => p.scans), ...(before ?? []).slice(0, n).map((p) => p.scans), 0));
  const top = ticks[ticks.length - 1];
  const x = (i: number) => PAD.left + (i / (n - 1)) * (width - PAD.left - PAD.right);
  const y = (v: number) => H - PAD.bottom - (v / top) * (H - PAD.top - PAD.bottom);
  const line = (p: Point[]) => curve(p.slice(0, n).map((d, i) => [x(i), y(d.scans)]));
  const last = now.length - 1;
  const done = partial && last > 0 ? now.slice(0, -1) : now;

  const first = now[0]?.date;
  const label = (i: number, long = false) => {
    if (!first) return "";
    const d = new Date(`${first}T00:00:00Z`);
    if (bucket === "month") d.setUTCMonth(d.getUTCMonth() + i); else d.setUTCDate(d.getUTCDate() + i);
    return d.toLocaleDateString("en-GB", bucket === "month"
      ? { month: long ? "long" : "short", year: long ? "numeric" : undefined, timeZone: "UTC" }
      : { day: "numeric", month: "short", weekday: long ? "short" : undefined, timeZone: "UTC" });
  };
  const room = Math.max(2, Math.floor((width - PAD.left) / 72));
  const every = Math.ceil(n / room);
  const marks = Array.from({ length: n }, (_, i) => i).filter((i) => i % every === 0);

  const move = (clientX: number) => {
    const left = box.current!.getBoundingClientRect().left;
    const i = Math.round(((clientX - left - PAD.left) / (width - PAD.left - PAD.right)) * (n - 1));
    setHover(Math.min(Math.max(i, 0), now.length - 1));
  };
  const h = hover !== null && now[hover] ? hover : null;

  return (
    <figure className="relative">
      <div ref={box} className="relative touch-pan-y select-none" tabIndex={0} role="group" aria-labelledby={title}
        onPointerMove={(e) => move(e.clientX)} onPointerDown={(e) => move(e.clientX)} onPointerLeave={() => setHover(null)} onBlur={() => setHover(null)}
        onKeyDown={(e) => {
          if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
          e.preventDefault();
          setHover((v) => Math.min(Math.max((v ?? now.length - 1) + (e.key === "ArrowRight" ? 1 : -1), 0), now.length - 1));
        }}>
        <span id={title} className="sr-only">Scans per {bucket}, {nowLabel}. Use the arrow keys to read each {bucket}.</span>
        <svg width={width} height={H} className="block" aria-hidden>
          {ticks.map((v) => (
            <g key={v}>
              <line x1={PAD.left} x2={width - PAD.right} y1={y(v)} y2={y(v)} stroke="#e8e8e6" />
              <text x={PAD.left - 10} y={y(v) + 4} textAnchor="end" className="num fill-mute text-[12px]">{v.toLocaleString("en-US")}</text>
            </g>
          ))}
          {marks.map((i) => (
            <text key={i} x={x(i)} y={H - 8} textAnchor={i === 0 ? "start" : i === n - 1 ? "end" : "middle"} className="fill-mute text-[12px]">{label(i)}</text>
          ))}
          {before && <path d={line(before)} fill="none" stroke="#9a9a97" strokeWidth={1.5} strokeDasharray="5 4" />}
          {done.length > 1 && (
            <path d={`${line(done)}L${x(done.length - 1)} ${y(0)}L${x(0)} ${y(0)}Z`} fill="#f2c400" fillOpacity={0.16} />
          )}
          <path d={line(done)} fill="none" stroke="#a87f00" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
          {done !== now && (
            <path d={`M${x(last - 1)} ${y(now[last - 1].scans)}L${x(last)} ${y(now[last].scans)}`} fill="none" stroke="#a87f00" strokeWidth={2} strokeDasharray="2 5" strokeLinecap="round" />
          )}
          {h !== null && <line x1={x(h)} x2={x(h)} y1={PAD.top} y2={y(0)} stroke="#171717" strokeOpacity={0.35} />}
          {now.length > 0 && (() => {
            const i = h ?? last;
            const open = partial && i === last;
            return <circle cx={x(i)} cy={y(now[i].scans)} r={4.5} fill={open ? "#fff" : "#a87f00"} stroke={open ? "#a87f00" : "#fff"} strokeWidth={2} />;
          })()}
        </svg>
        {h !== null && (
          <div role="status" className="pointer-events-none absolute top-0 z-10 w-max rounded-[10px] bg-ink px-3 py-2 text-[13px] text-white"
            style={{ left: Math.min(Math.max(x(h), 84), width - 84), transform: "translateX(-50%)" }}>
            <p className="font-medium">{label(h, true)}{partial && h === last ? ", so far" : ""}</p>
            <p className="num mt-0.5">{now[h].scans.toLocaleString("en-US")} scans, {now[h].checks.toLocaleString("en-US")} checked</p>
            {before?.[h] && <p className="num text-white/75">{before[h].scans.toLocaleString("en-US")} scans {beforeLabel}</p>}
          </div>
        )}
      </div>
      {before && (
        <figcaption className="mt-3 flex gap-5 text-[13px] text-soft">
          <span className="flex items-center gap-2"><i className="h-0.5 w-4 bg-gold-line" /> {nowLabel}</span>
          <span className="flex items-center gap-2"><i className="w-4 border-t-[1.5px] border-dashed border-[#9a9a97]" /> <span className="inline-block first-letter:uppercase">{beforeLabel}</span></span>
        </figcaption>
      )}
      {/* The wrapper clips the table. A table ignores the height that sr-only sets. */}
      <div className="sr-only"><table>
        <caption>Scans per {bucket}</caption>
        <thead><tr><th>Date</th><th>Scans</th><th>Codes checked</th></tr></thead>
        <tbody>{now.map((p) => <tr key={p.date}><td>{p.date}</td><td>{p.scans}</td><td>{p.checks}</td></tr>)}</tbody>
      </table></div>
    </figure>
  );
}
