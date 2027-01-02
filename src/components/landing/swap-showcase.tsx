"use client";

// The working swap card on a panel in the picked stock's colour. Picking a stock, here or inside the card,
// changes both. Form seen on aave.com (one huge rounded panel holding the real product) and
// app.uniswap.org (the working swap as the main object); only looked at, nothing copied.
import Link from "next/link";
import { useMemo, useState } from "react";
import { usePool } from "@/components/pool-provider";
import { SwapCard } from "@/components/swap-card";
import { NumberTicker } from "@/components/ui/number-ticker";
import type { DemoStock } from "@/lib/demo-data";
import type { ModeName } from "@/lib/mode";
import { feedsFromPool, toDollars } from "@/lib/prices";
import { stockColor } from "@/lib/stock-colors";
import { swapHref, type SwapPick } from "@/lib/swap-url";
import { cn } from "@/lib/utils";

export function SwapShowcase({ stocks, mode }: { stocks: DemoStock[]; mode: ModeName }) {
  const [pick, setPick] = useState<SwapPick>({ symbol: stocks[0].tokens[0].symbol, buying: true });
  const stock = stocks.find((s) => s.tokens.some((t) => t.symbol === pick.symbol)) ?? stocks[0];
  const shared = usePool();
  const state = shared?.pool.status === "ready" ? shared.pool.state : null;
  const price = useMemo(() => {
    const feed = state && feedsFromPool(state, stocks).find((f) => f.ticker === stock.ticker);
    return feed && feed.answer > 0n ? toDollars(feed.answer, feed.decimals) : null;
  }, [state, stocks, stock]);
  const [start] = useState(stock.price);

  return (
    <section id="swap" aria-labelledby="swap-title" className="terang bg-white">
      <div className="mx-auto max-w-[1240px] px-5 py-16 md:py-22">
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-end">
          <h2 id="swap-title" className="judul-besar max-w-[11ch]">
            Swap at the feed price
          </h2>
          <p className="teks text-tinta-lembut">
            The pool reads each stock&apos;s price from its feed and swaps at that price. A flat 0.3% fee is taken in
            USDC and stays in the pool.
          </p>
        </div>

        <div
          className="panel-saham mt-10 grid gap-10 rounded-[20px] p-5 sm:p-8 md:mt-14 md:rounded-[28px] lg:grid-cols-[minmax(0,1fr)_440px] lg:p-12"
          style={{ "--panel": stockColor(stock.ticker) } as React.CSSProperties}
        >
          <div className="flex flex-col justify-between gap-10">
            <div role="group" aria-label="Stock to swap" className="flex flex-wrap gap-2">
              {stocks.map((s) => {
                const current = s.ticker === stock.ticker;
                return (
                  <button
                    key={s.ticker}
                    type="button"
                    aria-pressed={current}
                    onClick={() => setPick({ symbol: s.tokens[0].symbol, buying: pick.buying })}
                    className={cn(
                      "tombol tombol-kecil focus-visible:outline-black",
                      current ? "bg-black text-white" : "tombol-garis text-black",
                    )}
                  >
                    {s.name}
                  </button>
                );
              })}
            </div>
            <div>
              <p className="judul">{stock.name}</p>
              <p className="angka angka-besar mt-2 text-[clamp(60px,9vw,128px)] leading-none tracking-[-0.05em]">
                {price === null ? (
                  "No price"
                ) : (
                  <>
                    $<NumberTicker value={price} startValue={start} decimalPlaces={2} stiffness={140} damping={26} />
                  </>
                )}
              </p>
              <ul className="mt-8 max-w-[46ch] space-y-3 text-[16px] leading-normal">
                <li>A price older than its limit is refused, so nobody swaps on a stale one.</li>
                <li>You always see the least you can receive. If the price moves past it, the swap stops.</li>
              </ul>
              <Link
                href={swapHref(pick.symbol, pick.buying)}
                className="tombol tombol-garis mt-8 text-black focus-visible:outline-black"
              >
                Open the full swap page
              </Link>
            </div>
          </div>
          <div className="kartu-tukar text-tinta">
            <SwapCard stocks={stocks} mode={mode} pick={pick} onPick={setPick} />
          </div>
        </div>
      </div>
    </section>
  );
}
