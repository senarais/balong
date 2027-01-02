"use client";

// Feature 5: the latest price of every stock, straight from its price feed (Chainlink, or a test
// feed with the same functions), with how old it is and when the pool would stop swapping on it.
// Landing form: one full-width line per stock on black, the price as the biggest thing in it, and the
// line under each stock doubles as the age meter (form seen on xstocks.fi, only looked at).
// The price counts to each new value with Magic UI "Number Ticker" (MIT)
// https://magicui.design/docs/components/number-ticker
import { TriangleAlert } from "lucide-react";
import { useMemo, useState } from "react";
import { LIVE_REFRESH_MS, usePool } from "@/components/pool-provider";
import { Banner, BannerIcon, BannerTitle } from "@/components/ui/banner";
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
import { stockColor } from "@/lib/stock-colors";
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
    <section id="prices" aria-labelledby="prices-title" className="bg-black text-white">
      <div className="mx-auto max-w-[1240px] px-5 py-16 md:py-22">
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
          <div>
            <h2 id="prices-title" className="judul-besar">
              Fresh price or no swap
            </h2>
            <p className="teks mt-5 max-w-[52ch] text-tinta-lembut">
              {isDemo
                ? "Sample feeds that move a little every few seconds, built like Chainlink feeds. Not market prices."
                : "Read from each stock's price feed through the pool. The pool only swaps on a price younger than the feed's age limit."}
            </p>
          </div>
          {shared && (
            <div className="flex flex-wrap items-center gap-3 lg:max-w-[420px] lg:justify-end">
              <button type="button" onClick={() => shared.setAutoUpdate(!auto)} aria-pressed={!auto} className="tombol tombol-garis">
                {auto ? "Pause updates" : "Resume updates"}
              </button>
              <button
                type="button"
                onClick={() => (isDemo ? shared.nextRound() : shared.reload())}
                className="tombol tombol-isi"
              >
                {isDemo ? "New price now" : "Read again"}
              </button>
              <UpdateLine isDemo={isDemo} auto={auto} refreshedAt={shared.refreshedAt} now={now} />
            </div>
          )}
        </div>

        {pool?.status === "loading" && (
          <p role="status" className="teks mt-12 text-tinta-lembut">
            Reading the price feeds…
          </p>
        )}
        {pool?.status === "error" && (
          <p role="alert" className="mt-12 rounded-[20px] bg-turun/15 p-5 text-[16px] text-turun">
            The pool could not be read, so there are no prices to show. Swaps stay off until it can be read.
          </p>
        )}
        {shared?.refreshError && (
          <p role="alert" className="mt-10 rounded-[20px] bg-permukaan p-5 text-[16px]">
            The last read failed ({shared.refreshError}). These prices are from the read before it.
          </p>
        )}

        {feeds.length > 0 && (
          <ul className="mt-10 border-t border-garis md:mt-14" aria-label="Latest price of each stock">
            {feeds.map((f) => (
              <FeedRow
                key={f.feed}
                feed={f}
                now={now === null || !state ? now : chainNow(state, now)}
                isDemo={isDemo}
                onAge={() => shared?.ageFeed(f.feed)}
              />
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

function UpdateLine({ isDemo, auto, refreshedAt, now }: { isDemo: boolean; auto: boolean; refreshedAt: number | null; now: number | null }) {
  let text: string;
  if (!auto) text = "Updates paused";
  else if (isDemo) text = "New sample round every 10s";
  else text = `Read every ${LIVE_REFRESH_MS / 1000}s`;
  if (!isDemo && refreshedAt !== null && now !== null) text += `, last read ${formatAge(Math.max(0, now - refreshedAt))}`;
  return (
    <span className="basis-full text-[14px] text-tinta-lembut lg:text-right" aria-live="polite">
      {text}
    </span>
  );
}

function FeedRow({ feed: f, now, isDemo, onAge }: { feed: FeedPrice; now: number | null; isDemo: boolean; onAge: () => void }) {
  const fresh = now === null ? null : freshness(f.updatedAt, f.answer, f.maxPriceAge, now);
  const price = f.answer > 0n ? toDollars(f.answer, f.decimals) : null;
  const [start] = useState(price ?? 0);
  const change = changeOf(f.history, f.decimals);
  const label = fresh ? FRESHNESS_TEXT[fresh.state] : null;
  const stopped = fresh !== null && (fresh.state === "stale" || fresh.state === "unreadable");
  return (
    <li className="pt-8 md:pt-10">
      <div className="grid gap-x-10 gap-y-5 lg:grid-cols-[230px_minmax(0,1fr)_320px] lg:items-center">
        <div className="flex items-start justify-between gap-4 lg:block">
          <div>
            <h3 className="judul">{f.name}</h3>
            <p className="mt-1 text-[14px] text-tinta-lembut">{f.description}</p>
          </div>
          {label && (
            <Status tone={label.tone} className="lg:mt-4">
              <StatusIndicator />
              <StatusLabel>{label.label}</StatusLabel>
            </Status>
          )}
        </div>

        <div className="flex flex-wrap items-baseline gap-x-5 gap-y-2">
          <p
            className={cn(
              "angka angka-besar text-[clamp(56px,8vw,112px)] leading-none tracking-[-0.05em]",
              stopped && "text-tinta-lembut line-through decoration-[6px]",
            )}
          >
            {price === null ? (
              "–"
            ) : (
              <>
                $<NumberTicker value={price} startValue={start} decimalPlaces={2} />
              </>
            )}
          </p>
          {change && (
            <span className="text-[16px]" title="Change across the line beside it">
              <TickerPriceChange change={change.pct} />
            </span>
          )}
        </div>
        <Sparkline history={f.history} decimals={f.decimals} ticker={f.ticker} stopped={stopped} />
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-x-8 gap-y-4 md:mt-8">
        <dl className="grid flex-1 grid-cols-2 gap-x-8 gap-y-3 text-[14px] sm:flex sm:flex-wrap">
          <Row term="Updated" value={fresh === null ? "…" : fresh.age === null ? "Never" : formatAge(fresh.age)} />
          <Row term="Round" value={f.round > 0n ? `#${f.round.toString()}` : "–"} />
          <Row term="Swaps stop after" value={formatSpan(f.maxPriceAge)} />
          <Row term="Used by" value={f.tokens.join(", ")} />
        </dl>
        {isDemo && !stopped && (
          <button type="button" onClick={onAge} className="tombol tombol-garis tombol-kecil">
            Try an old price
          </button>
        )}
      </div>

      {stopped && (
        <Banner tone="warn" className="mt-6" role="alert">
          <BannerIcon icon={TriangleAlert} />
          <BannerTitle>
            {fresh?.state === "unreadable"
              ? `No usable ${f.ticker} price, so ${f.tokens.join(" and ")} can't be swapped.`
              : `The ${f.ticker} price is older than ${formatSpan(f.maxPriceAge)}, so swaps of ${f.tokens.join(" and ")} are paused until the feed sends a new one.`}
          </BannerTitle>
        </Banner>
      )}
      <AgeLine fresh={fresh} maxAge={f.maxPriceAge} ticker={f.ticker} />
    </li>
  );
}

/** The line under a stock. It fills up in the stock's colour as the price gets older. */
function AgeLine({ fresh, maxAge, ticker }: { fresh: Freshness | null; maxAge: number; ticker: string }) {
  if (!fresh || fresh.age === null) return <div className="mt-6 h-[3px] bg-garis md:mt-8" />;
  const used = Math.min(100, (fresh.age / maxAge) * 100);
  const text = fresh.state === "stale" ? "Older than the limit" : `${formatSpan(fresh.left)} left before swaps stop`;
  return (
    <div className="mt-5">
      <p className="text-right text-[13px] text-tinta-lembut">{text}</p>
      <div
        role="meter"
        aria-label={`Age of the ${ticker} price`}
        aria-valuemin={0}
        aria-valuemax={maxAge}
        aria-valuenow={Math.min(fresh.age, maxAge)}
        aria-valuetext={text}
        className="mt-2 h-[3px] bg-garis"
      >
        <div
          className="h-full origin-left transition-transform duration-700"
          style={{
            transform: `scaleX(${Math.max(0.01, used / 100)})`,
            background: fresh.state === "stale" ? "var(--turun)" : stockColor(ticker),
          }}
        />
      </div>
    </div>
  );
}

function Sparkline({ history, decimals, ticker, stopped }: { history: PricePoint[]; decimals: number; ticker: string; stopped: boolean }) {
  const W = 320;
  const H = 96;
  if (history.length < 2) {
    return <p className="text-[14px] text-tinta-lembut">One round so far, the chart starts with the next one.</p>;
  }
  const values = history.map((p) => toDollars(p.price, decimals));
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pts = values.map((v, i) => [(i / (values.length - 1)) * W, H - 6 - ((v - min) / span) * (H - 12)] as const);
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const stroke = stopped ? "var(--tinta-lembut)" : stockColor(ticker);
  const [lx, ly] = pts[pts.length - 1];
  return (
    <figure className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="h-20 w-full lg:h-24" aria-hidden="true">
        <path d={line} fill="none" stroke={stroke} strokeWidth={4} vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
      </svg>
      <span
        aria-hidden="true"
        className="absolute size-3.5 -translate-1/2 rounded-full border-2 border-black"
        style={{ left: `${(lx / W) * 100}%`, top: `${(ly / H) * 100}%`, background: stroke }}
      />
      <figcaption className="sr-only">
        {`${ticker} over the last ${history.length} rounds: from ${usd.format(values[0])} to ${usd.format(values[values.length - 1])}, low ${usd.format(min)}, high ${usd.format(max)}.`}
      </figcaption>
    </figure>
  );
}

function Row({ term, value }: { term: string; value: string }) {
  return (
    <div className="sm:flex sm:gap-2">
      <dt className="text-tinta-lembut">{term}</dt>
      <dd className="angka font-semibold">{value}</dd>
    </div>
  );
}
