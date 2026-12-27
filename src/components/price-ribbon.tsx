"use client";

// The moving price strip under the hero. Feature 5: it now shows each token's latest feed price
// and the change across the recent rounds (the same numbers as "Latest prices"), instead of fixed
// sample numbers. Magic UI "Marquee" (MIT) with Kibo UI "Ticker" (MIT) items, as before.
import { useMemo } from "react";
import { usePool } from "@/components/pool-provider";
import { Marquee } from "@/components/ui/marquee";
import { Ticker, TickerIcon, TickerPrice, TickerPriceChange, TickerSymbol } from "@/components/ui/ticker";
import type { DemoStock } from "@/lib/demo-data";
import { changeOf, feedsFromPool, toDollars } from "@/lib/prices";

export function PriceRibbon({ stocks }: { stocks: DemoStock[] }) {
  const shared = usePool();
  const state = shared?.pool.status === "ready" ? shared.pool.state : null;
  const items = useMemo(() => {
    if (!state) return [];
    return feedsFromPool(state, stocks).flatMap((f) => {
      const change = changeOf(f.history, f.decimals);
      return f.tokens.map((symbol) => ({
        symbol,
        price: f.answer > 0n ? toDollars(f.answer, f.decimals) : null,
        change: change?.pct ?? null,
      }));
    });
  }, [state, stocks]);
  if (items.length === 0) {
    return (
      <section aria-label="Price strip" className="border-b border-garis bg-permukaan py-3 text-center text-[13px] text-tinta-lembut">
        {shared?.pool.status === "error" ? "Prices can't be read right now." : "Reading prices…"}
      </section>
    );
  }
  return (
    <section aria-label="Price strip" className="border-b border-garis bg-permukaan py-3">
      <Marquee pauseOnHover className="[--duration:36s] [--gap:2.5rem]">
        {items.map((t) => (
          <Ticker key={t.symbol}>
            <TickerIcon symbol={t.symbol} />
            <TickerSymbol symbol={t.symbol} />
            {t.price === null ? <span className="text-tinta-lembut">no price</span> : <TickerPrice price={t.price} />}
            {t.change !== null && <TickerPriceChange change={t.change} />}
          </Ticker>
        ))}
      </Marquee>
    </section>
  );
}
