"use client";

// Feature 8: the swap page's larger price chart, one point per feed round.
// Form follows shadcn/ui "Area Chart - Interactive" (MIT) https://ui.shadcn.com/charts/area
// (a card with a title, a range picker on the right, a soft gradient area under the line and a
// tooltip that follows the pointer). shadcn's chart is built on Recharts; Balong draws the same
// form in plain SVG so no chart library is added. The chart also works from the keyboard: focus
// it and use the arrow keys, Home and End; the round in focus is read out.
import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent, type PointerEvent } from "react";
import { toDollars, type PricePoint } from "@/lib/prices";
import { cn } from "@/lib/utils";

// The drawing is sized to the box it sits in, so text stays at its real size on a phone.
const DEFAULT_W = 640;
const H = 240;
const PAD = { top: 16, right: 12, bottom: 30, left: 64 };
const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const time = new Intl.DateTimeFormat("en-US", { hour: "2-digit", minute: "2-digit" });

export const CHART_RANGES = [
  { id: "recent", label: "Last 12 rounds", count: 12 },
  { id: "all", label: "All rounds", count: Infinity },
] as const;
export type ChartRange = (typeof CHART_RANGES)[number]["id"];

const noSubscribe = () => () => {};

type Point = { round: bigint; price: number; at: number; x: number; y: number };

export function PriceChart({
  history,
  decimals,
  ticker,
  stopped,
  flat = false,
  className,
}: {
  history: PricePoint[];
  decimals: number;
  ticker: string;
  stopped: boolean;
  /** No fill under the line and no shadow on the tooltip (the swap page's flat look). */
  flat?: boolean;
  className?: string;
}) {
  const gradientId = useId();
  const boxRef = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(DEFAULT_W);
  useEffect(() => {
    const el = boxRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([entry]) => {
      const width = Math.round(entry.contentRect.width);
      if (width > 0) setW(width);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // Clock times depend on the browser's time zone, so they are drawn only after hydration.
  const inBrowser = useSyncExternalStore(noSubscribe, () => true, () => false);
  const [range, setRange] = useState<ChartRange>("all");
  const [active, setActive] = useState<number | null>(null);
  const count = CHART_RANGES.find((r) => r.id === range)!.count;
  const shown = useMemo(() => history.filter((p) => p.price > 0n).slice(-count), [history, count]);

  const { points, ticks } = useMemo(() => {
    const prices = shown.map((p) => toDollars(p.price, decimals));
    if (prices.length === 0) return { points: [] as Point[], ticks: [] as { y: number; value: number }[] };
    let lo = Math.min(...prices);
    let hi = Math.max(...prices);
    const pad = (hi - lo) * 0.15 || hi * 0.01 || 1;
    lo -= pad;
    hi += pad;
    const innerW = W - PAD.left - PAD.right;
    const innerH = H - PAD.top - PAD.bottom;
    const step = prices.length > 1 ? innerW / (prices.length - 1) : 0;
    const yOf = (v: number) => PAD.top + innerH - ((v - lo) / (hi - lo)) * innerH;
    return {
      points: shown.map((p, i) => ({
        round: p.round,
        price: prices[i],
        at: p.at,
        x: PAD.left + (prices.length > 1 ? i * step : innerW / 2),
        y: yOf(prices[i]),
      })),
      ticks: [0, 0.5, 1].map((f) => {
        const value = lo + (hi - lo) * (1 - f);
        return { y: PAD.top + innerH * f, value };
      }),
    };
  }, [shown, decimals, W]);

  const focus = active !== null && points[active] ? points[active] : null;
  const last = points.at(-1) ?? null;
  const rising = points.length > 1 && points[points.length - 1].price >= points[0].price;
  const line = points.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  const area =
    points.length > 1 ? `${line} L${points.at(-1)!.x.toFixed(1)},${H - PAD.bottom} L${points[0].x.toFixed(1)},${H - PAD.bottom} Z` : "";

  function onPointer(e: PointerEvent<SVGSVGElement>) {
    if (points.length === 0) return;
    const box = e.currentTarget.getBoundingClientRect();
    if (box.width === 0) return;
    const x = ((e.clientX - box.left) / box.width) * W;
    let best = 0;
    for (let i = 1; i < points.length; i++) if (Math.abs(points[i].x - x) < Math.abs(points[best].x - x)) best = i;
    setActive(best);
  }
  function onKey(e: KeyboardEvent<SVGSVGElement>) {
    if (points.length === 0) return;
    const at = active ?? points.length - 1;
    let next: number | null = null;
    if (e.key === "ArrowLeft") next = Math.max(0, at - 1);
    else if (e.key === "ArrowRight") next = Math.min(points.length - 1, at + 1);
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = points.length - 1;
    else if (e.key === "Escape") setActive(null);
    if (next !== null) {
      e.preventDefault();
      setActive(next);
    }
  }

  const tone = stopped ? "text-ink-soft" : rising ? "text-gain" : "text-loss";
  return (
    <div className={cn("min-w-0", className)}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-[13px] text-ink-soft" aria-live="polite">
          {focus
            ? `Round #${focus.round.toString()} · ${usd.format(focus.price)} · ${time.format(focus.at * 1000)}`
            : points.length > 0
              ? `${points.length} ${points.length === 1 ? "round" : "rounds"} of the ${ticker} / USD feed`
              : `No ${ticker} rounds to draw yet`}
        </p>
        <div role="radiogroup" aria-label="Chart range" className="inline-flex rounded-full border border-line bg-mist p-0.5">
          {CHART_RANGES.map((r) => (
            <button
              key={r.id}
              type="button"
              role="radio"
              aria-checked={range === r.id}
              onClick={() => {
                setRange(r.id);
                setActive(null);
              }}
              className={cn(
                "h-8 cursor-pointer rounded-full px-3 text-[13px] font-medium",
                "focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-moss",
                range === r.id ? "bg-surface text-ink shadow-sm" : "text-ink-soft hover:text-ink",
              )}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>

      <div ref={boxRef} className="relative mt-3">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={cn("block h-auto w-full touch-pan-y rounded-[16px] outline-none focus-visible:ring-2 focus-visible:ring-moss", tone)}
          role="img"
          aria-label={
            last
              ? `${ticker} price over ${points.length} ${points.length === 1 ? "round" : "rounds"}, from ${usd.format(points[0].price)} to ${usd.format(last.price)}. Use the arrow keys to read each round.`
              : `${ticker} price chart, empty`
          }
          tabIndex={points.length > 0 ? 0 : -1}
          onPointerMove={onPointer}
          onPointerDown={onPointer}
          onPointerLeave={() => setActive(null)}
          onKeyDown={onKey}
          onBlur={() => setActive(null)}
        >
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="currentColor" stopOpacity={0.22} />
              <stop offset="100%" stopColor="currentColor" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          {ticks.map((t) => (
            <g key={t.y}>
              <line x1={PAD.left} x2={W - PAD.right} y1={t.y} y2={t.y} className="stroke-line" strokeDasharray="3 4" />
              <text x={PAD.left - 8} y={t.y + 4} textAnchor="end" className="figure fill-ink-soft text-[12px]">
                {usd.format(t.value)}
              </text>
            </g>
          ))}
          {inBrowser && points.length > 1 && (
            <>
              <text x={PAD.left} y={H - 8} className="fill-ink-soft text-[12px]">
                {time.format(points[0].at * 1000)}
              </text>
              <text x={W - PAD.right} y={H - 8} textAnchor="end" className="fill-ink-soft text-[12px]">
                {time.format(last!.at * 1000)}
              </text>
            </>
          )}
          {area && !flat && <path d={area} fill={`url(#${gradientId})`} />}
          {line && (
            <path
              d={line}
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinejoin="round"
              strokeLinecap="round"
              strokeDasharray={stopped ? "5 5" : undefined}
            />
          )}
          {last && !focus && <circle cx={last.x} cy={last.y} r={4} fill="currentColor" />}
          {focus && (
            <g aria-hidden="true">
              <line x1={focus.x} x2={focus.x} y1={PAD.top} y2={H - PAD.bottom} className="stroke-ink-soft/50" />
              <circle cx={focus.x} cy={focus.y} r={5} fill="currentColor" className="stroke-surface" strokeWidth={2} />
            </g>
          )}
        </svg>
        {focus && (
          <div
            aria-hidden="true"
            className={cn("pointer-events-none absolute top-2 rounded-[12px] whitespace-nowrap border border-line bg-surface px-3 py-2 text-[12px]", !flat && "shadow-[0_10px_24px_-14px_rgb(14_43_39/0.5)]")}
            style={
              focus.x > W * 0.6
                ? { right: `${((W - focus.x) / W) * 100 + 2}%` }
                : { left: `${(focus.x / W) * 100 + 2}%` }
            }
          >
            <p className="figure text-[14px] font-semibold text-ink">{usd.format(focus.price)}</p>
            <p className="text-ink-soft">
              Round #{focus.round.toString()} · {time.format(focus.at * 1000)}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
