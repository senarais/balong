import { MagicCard } from "@/components/ui/magic-card";
import { Marquee } from "@/components/ui/marquee";
import { NumberTicker } from "@/components/ui/number-ticker";
import { OrbitingCircles } from "@/components/ui/orbiting-circles";
import { Ripple } from "@/components/ui/ripple";
import {
  Ticker,
  TickerIcon,
  TickerPrice,
  TickerPriceChange,
  TickerSymbol,
} from "@/components/ui/ticker";
import { TokenIcon } from "@/components/token-icon";
import { DEMO_STOCKS } from "@/lib/demo-data";

const tokenRows = DEMO_STOCKS.flatMap((stock) =>
  stock.tokens.map((token) => ({ ...token, price: stock.price, change: stock.change24h })),
);

export default function Home() {
  const issuers = new Set(tokenRows.map((t) => t.issuer)).size;
  return (
    <>
      <section className="relative overflow-hidden bg-dalam text-dalam-teks">
        <div className="mx-auto grid max-w-[1120px] items-center gap-10 px-5 py-16 md:grid-cols-[1.1fr_1fr] md:py-24">
          <div className="relative z-10">
            <h1 className="text-[36px] leading-[1.08] font-semibold tracking-tight md:text-[52px]">
              One pool for every tokenized stock.
            </h1>
            <p className="mt-5 max-w-[34ch] text-[17px] leading-relaxed text-dalam-teks/75">
              Swap USDC with official tokenized stocks from Ondo and xStocks. One shared pool, Chainlink
              prices, a flat 0.3% fee.
            </p>
            <dl className="mt-10 flex gap-10">
              <div>
                <dt className="text-[13px] text-dalam-teks/60">Stocks</dt>
                <dd className="text-[26px] font-semibold">
                  <NumberTicker value={DEMO_STOCKS.length} className="text-dalam-teks" />
                </dd>
              </div>
              <div>
                <dt className="text-[13px] text-dalam-teks/60">Issuers</dt>
                <dd className="text-[26px] font-semibold">
                  <NumberTicker value={issuers} className="text-dalam-teks" />
                </dd>
              </div>
              <div>
                <dt className="text-[13px] text-dalam-teks/60">Pool fee</dt>
                <dd className="text-[26px] font-semibold">
                  <NumberTicker value={0.3} decimalPlaces={1} className="text-dalam-teks" />%
                </dd>
              </div>
            </dl>
          </div>
          <div className="relative mx-auto flex aspect-square w-full max-w-[420px] items-center justify-center">
            <Ripple mainCircleSize={150} numCircles={6} className="mask-[radial-gradient(circle,white_35%,transparent_70%)]" />
            <OrbitingCircles radius={150} iconSize={44} duration={28}>
              {DEMO_STOCKS.slice(0, 3).map((s) => (
                <TokenIcon key={s.ticker} symbol={s.ticker} className="size-11 text-[13px]" />
              ))}
            </OrbitingCircles>
            <OrbitingCircles radius={92} iconSize={36} duration={20} reverse>
              {tokenRows.slice(0, 3).map((t) => (
                <TokenIcon key={t.symbol} symbol={t.symbol} className="size-9 text-[11px]" />
              ))}
            </OrbitingCircles>
            <TokenIcon symbol="USDC" className="relative z-10 size-16 text-[15px] shadow-lg" />
          </div>
        </div>
      </section>

      <section aria-label="Prices" className="border-b border-garis bg-permukaan py-3">
        <Marquee pauseOnHover className="[--duration:36s] [--gap:2.5rem]">
          {tokenRows.map((t) => (
            <Ticker key={t.symbol}>
              <TickerIcon symbol={t.symbol} />
              <TickerSymbol symbol={t.symbol} />
              <TickerPrice price={t.price} />
              <TickerPriceChange change={t.change} />
            </Ticker>
          ))}
        </Marquee>
      </section>

      <section className="mx-auto max-w-[1120px] px-5 py-16">
        <h2 className="text-[26px] font-semibold tracking-tight">Every issuer, side by side</h2>
        <p className="mt-2 max-w-[60ch] text-[15px] text-tinta-lembut">
          The same stock can come from more than one issuer. Balong lists each official token and prices it
          from the same feed, so you can pick the one you want.
        </p>
        <ul className="mt-8 grid gap-4 sm:grid-cols-3">
          {DEMO_STOCKS.map((stock) => (
            <li key={stock.ticker} className="rounded-[24px]">
              <MagicCard className="rounded-[24px] p-6">
              <div className="flex items-center gap-3">
                <TokenIcon symbol={stock.ticker} className="size-10" />
                <div>
                  <p className="font-semibold">{stock.name}</p>
                  <p className="text-[13px] text-tinta-lembut">{stock.ticker}</p>
                </div>
              </div>
              <ul className="mt-5 space-y-2 text-[15px]">
                {stock.tokens.map((token) => (
                  <li key={token.symbol} className="flex items-center justify-between rounded-[14px] bg-kabut px-3 py-2">
                    <span className="font-medium">{token.symbol}</span>
                    <span className="text-[13px] text-tinta-lembut">{token.issuer}</span>
                  </li>
                ))}
              </ul>
              </MagicCard>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
