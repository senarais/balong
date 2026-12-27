"use client";

// Feature 5: the latest price of every stock, straight from its price feed (Chainlink, or a test
// feed with the same functions), with how old it is and when the pool would stop swapping on it.
// - Each stock card is Magic UI "Magic Card" (MIT) https://magicui.design/docs/components/magic-card
// - The price counts to each new value with Magic UI "Number Ticker" (MIT)
//   https://magicui.design/docs/components/number-ticker
// - The change arrow is Kibo UI "Ticker" (MIT) https://www.kibo-ui.com/components/ticker
// - Fresh / getting old / too old is Kibo UI "Status" (MIT) https://www.kibo-ui.com/components/status
// - A stopped feed is called out with Kibo UI "Banner" (MIT) https://www.kibo-ui.com/components/banner
// The small price chart and the age bar are plain SVG/HTML in the palette.
import { Clock3, Pause, Play, RefreshCw, TriangleAlert } from "lucide-react";
import { useMemo, useState } from "react";
import { LIVE_REFRESH_MS, usePool } from "@/components/pool-provider";
import { TokenIcon } from "@/components/token-icon";
import { Banner, BannerIcon, BannerTitle } from "@/components/ui/banner";
import { MagicCard } from "@/components/ui/magic-card";
import { NumberTicker } from "@/components/ui/number-ticker";
import { Status, StatusIndicator, StatusLabel, type StatusTone } from "@/components/ui/status";
import { TickerPriceChange } from "@/components/ui/ticker";
import type { DemoStock } from "@/lib/demo-data";
import {
  chainNow,
  changeOf,
  feedsFromPool,
  formatAge,
  formatSpan,
  freshness,
  toDollars,
  type FeedPrice,
  type Freshness,
  type PricePoint,
} from "@/lib/prices";
import { useNow } from "@/lib/use-now";
import { cn } from "@/lib/utils";

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

export const FRESHNESS_TEXT: Record<Freshness["state"], { label: string; tone: StatusTone }> = {
  fresh: { label: "Fresh", tone: "ok" },
  aging: { label: "Getting old", tone: "wait" },
  stale: { label: "Too old", tone: "alert" },
  unreadable: { label: "No price", tone: "alert" },
};

export function PriceBoard({ stocks }: { stocks: DemoStock[] }) {
  const shared = usePool();
  const now = useNow();
  const pool = shared?.pool;
  const state = pool?.status === "ready" ? pool.state : null;
  const feeds = useMemo(() => (state ? feedsFromPool(state, stocks) : []), [state, stocks]);
  const isDemo = shared?.mode !== "asli";
  const auto = shared?.autoUpdate ?? false;

  return (
    <section id="prices" aria-labelledby="prices-title" className="mx-auto max-w-[1120px] px-5 py-16">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 id="prices-title" className="text-[26px] font-semibold tracking-tight">
            Latest prices
          </h2>
          <p className="mt-2 max-w-[62ch] text-[15px] text-tinta-lembut">
            {isDemo
              ? "Sample feeds that move a little every few seconds, built like Chainlink feeds. Not market prices."
              : "Read from each stock's price feed through the pool. The pool only swaps on a price younger than the feed's age limit."}
          </p>
        </div>
        {shared && (
          <div className="flex flex-wrap items-center gap-2">
            <UpdateLine isDemo={isDemo} auto={auto} refreshedAt={shared.refreshedAt} now={now} />
            <button
              type="button"
              onClick={() => shared.setAutoUpdate(!auto)}
              aria-pressed={!auto}
              className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-[14px] border border-garis bg-permukaan px-3 text-[14px] font-medium hover:border-lumut/60"
            >
              {auto ? <Pause className="size-4" aria-hidden="true" /> : <Play className="size-4" aria-hidden="true" />}
              {auto ? "Pause updates" : "Resume updates"}
            </button>
            <button
              type="button"
              onClick={() => (isDemo ? shared.nextRound() : shared.reload())}
              className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-[14px] bg-lumut px-3 text-[14px] font-medium text-white hover:bg-lumut-tua"
            >
              <RefreshCw className="size-4" aria-hidden="true" />
              {isDemo ? "New price now" : "Read again"}
            </button>
          </div>
        )}
      </div>

      {pool?.status === "loading" && (
        <p role="status" className="mt-8 text-[15px] text-tinta-lembut">
          Reading the price feeds…
        </p>
      )}
      {pool?.status === "error" && (
        <p role="alert" className="mt-8 rounded-[16px] bg-turun/10 p-4 text-[15px] text-turun">
          The pool could not be read, so there are no prices to show. Swaps stay off until it can be read.
        </p>
      )}
      {shared?.refreshError && (
        <p role="alert" className="mt-6 rounded-[16px] bg-koi-muda p-3 text-[14px] text-koi-tua">
          The last read failed ({shared.refreshError}). These prices are from the read before it.
        </p>
      )}

      {feeds.length > 0 && (
        <ul className="mt-8 grid gap-4 md:grid-cols-3" aria-label="Latest price of each stock">
          {feeds.map((f) => (
            <li key={f.feed} className="rounded-[24px]">
              <FeedCard feed={f} now={now === null || !state ? now : chainNow(state, now)} isDemo={isDemo} onAge={() => shared?.ageFeed(f.feed)} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function UpdateLine({ isDemo, auto, refreshedAt, now }: { isDemo: boolean; auto: boolean; refreshedAt: number | null; now: number | null }) {
  let text: string;
  if (!auto) text = "Updates paused";
  else if (isDemo) text = "New sample round every 10s";
  else text = `Read every ${LIVE_REFRESH_MS / 1000}s`;
  if (!isDemo && refreshedAt !== null && now !== null) text += ` · last read ${formatAge(Math.max(0, now - refreshedAt))}`;
  return (
    <span className="inline-flex items-center gap-1.5 text-[13px] text-tinta-lembut" aria-live="polite">
      <Clock3 className="size-3.5" aria-hidden="true" />
      {text}
    </span>
  );
}

function FeedCard({ feed: f, now, isDemo, onAge }: { feed: FeedPrice; now: number | null; isDemo: boolean; onAge: () => void }) {
  const fresh = now === null ? null : freshness(f.updatedAt, f.answer, f.maxPriceAge, now);
  const price = f.answer > 0n ? toDollars(f.answer, f.decimals) : null;
  const [start] = useState(price ?? 0);
  const change = changeOf(f.history, f.decimals);
  const label = fresh ? FRESHNESS_TEXT[fresh.state] : null;
  const stopped = fresh !== null && (fresh.state === "stale" || fresh.state === "unreadable");
  return (
    <MagicCard className="h-full rounded-[24px] p-5" aria-label={`${f.name} price`}>
      <div className="flex items-center gap-3">
        <TokenIcon symbol={f.ticker} className="size-10" />
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{f.name}</p>
          <p className="truncate text-[13px] text-tinta-lembut">{f.description}</p>
        </div>
        {label && (
          <Status tone={label.tone}>
            <StatusIndicator />
            <StatusLabel>{label.label}</StatusLabel>
          </Status>
        )}
      </div>

      <div className="mt-4 flex items-end justify-between gap-3">
        <p className={cn("angka text-[30px] leading-none font-semibold", stopped && "text-tinta-lembut line-through decoration-2")}>
          {price === null ? (
            "–"
          ) : (
            <>
              $<NumberTicker value={price} startValue={start} decimalPlaces={2} />
            </>
          )}
        </p>
        {change && (
          <span className="text-[13px]" title="Change across the chart below">
            <TickerPriceChange change={change.pct} />
          </span>
        )}
      </div>
      <Sparkline history={f.history} decimals={f.decimals} ticker={f.ticker} stopped={stopped} />

      <dl className="mt-3 space-y-1.5 text-[13px]">
        <Row term="Updated" value={fresh === null ? "…" : fresh.age === null ? "Never" : formatAge(fresh.age)} />
        <Row term="Round" value={f.round > 0n ? `#${f.round.toString()}` : "–"} />
        <Row term="Swaps stop after" value={formatSpan(f.maxPriceAge)} />
        <Row term="Used by" value={f.tokens.join(", ")} />
      </dl>
      <AgeBar fresh={fresh} maxAge={f.maxPriceAge} ticker={f.ticker} />

      {stopped && (
        <Banner tone="warn" className="mt-4" role="alert">
          <BannerIcon icon={TriangleAlert} />
          <BannerTitle>
            {fresh?.state === "unreadable"
              ? `No usable ${f.ticker} price, so ${f.tokens.join(" and ")} can't be swapped.`
              : `The ${f.ticker} price is older than ${formatSpan(f.maxPriceAge)}, so swaps of ${f.tokens.join(" and ")} are paused until the feed sends a new one.`}
          </BannerTitle>
        </Banner>
      )}
      {isDemo && !stopped && (
        <button
          type="button"
          onClick={onAge}
          className="mt-4 cursor-pointer text-[13px] font-medium text-lumut hover:underline"
        >
          Try an old price
        </button>
      )}
    </MagicCard>
  );
}

function AgeBar({ fresh, maxAge, ticker }: { fresh: Freshness | null; maxAge: number; ticker: string }) {
  if (!fresh || fresh.age === null) return null;
  const used = Math.min(100, (fresh.age / maxAge) * 100);
  return (
    <div className="mt-3">
      <div
        role="meter"
        aria-label={`Age of the ${ticker} price`}
        aria-valuemin={0}
        aria-valuemax={maxAge}
        aria-valuenow={Math.min(fresh.age, maxAge)}
        aria-valuetext={fresh.state === "stale" ? "Older than the limit" : `${formatSpan(fresh.left)} left before swaps stop`}
        className="h-1.5 overflow-hidden rounded-full bg-kabut"
      >
        <div
          className={cn(
            "h-full rounded-full transition-[width] duration-700",
            fresh.state === "fresh" ? "bg-lumut" : fresh.state === "aging" ? "bg-koi" : "bg-turun",
          )}
          style={{ width: `${Math.max(2, used)}%` }}
        />
      </div>
      <p className="mt-1 text-[12px] text-tinta-lembut">
        {fresh.state === "stale" ? "Older than the limit" : `${formatSpan(fresh.left)} left before swaps stop`}
      </p>
    </div>
  );
}

function Sparkline({ history, decimals, ticker, stopped }: { history: PricePoint[]; decimals: number; ticker: string; stopped: boolean }) {
  const W = 300;
  const H = 64;
  if (history.length < 2) {
    return <p className="mt-3 h-16 text-[12px] text-tinta-lembut">One round so far, the chart starts with the next one.</p>;
  }
  const values = history.map((p) => toDollars(p.price, decimals));
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pts = values.map((v, i) => [(i / (values.length - 1)) * W, H - 6 - ((v - min) / span) * (H - 12)] as const);
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const up = values[values.length - 1] >= values[0];
  const stroke = stopped ? "var(--tinta-lembut)" : up ? "var(--naik)" : "var(--turun)";
  const [lx, ly] = pts[pts.length - 1];
  return (
    <figure className="mt-3">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="h-16 w-full" aria-hidden="true">
        <path d={`${line} L${W},${H} L0,${H} Z`} fill={stroke} opacity={0.08} />
        <path d={line} fill="none" stroke={stroke} strokeWidth={2} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
        <circle cx={lx} cy={ly} r={3.5} fill={stroke} />
      </svg>
      <figcaption className="sr-only">
        {`${ticker} over the last ${history.length} rounds: from ${usd.format(values[0])} to ${usd.format(values[values.length - 1])}, low ${usd.format(min)}, high ${usd.format(max)}.`}
      </figcaption>
    </figure>
  );
}

function Row({ term, value }: { term: string; value: string }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-tinta-lembut">{term}</dt>
      <dd className="angka text-right font-medium">{value}</dd>
    </div>
  );
}
