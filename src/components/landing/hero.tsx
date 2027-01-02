import Link from "next/link";
import { PoolCanvas } from "@/components/landing/pool-canvas";
import type { DemoStock } from "@/lib/demo-data";
import { stockColor, USDC_COLOR } from "@/lib/stock-colors";

export function Hero({ stocks }: { stocks: DemoStock[] }) {
  // First one issuer's token of every stock, then the other's, so neighbours in the water differ in colour.
  const most = Math.max(...stocks.map((s) => s.tokens.length));
  const coins = Array.from({ length: most }, (_, i) =>
    stocks.flatMap((s) => (s.tokens[i] ? [{ symbol: s.tokens[i].symbol, color: stockColor(s.ticker) }] : [])),
  ).flat();
  return (
    <section className="kolam">
      <PoolCanvas coins={coins} water={USDC_COLOR} />
      <div className="pointer-events-none mx-auto flex max-w-[1240px] flex-col gap-8 px-5 pt-10 md:flex-row md:items-end md:justify-between md:pt-16">
        <h1 className="judul-raksasa">
          Many stocks.
          <br />
          One pool.
        </h1>
        <div className="max-w-[340px] md:pb-3">
          <p className="teks">
            Swap USDC with official tokenized stocks from Ondo and xStocks. Every stock shares the same reserve.
          </p>
          <div className="pointer-events-auto mt-6 flex flex-wrap gap-3">
            <Link href="/swap" className="tombol tombol-isi">
              Start a swap
            </Link>
            <a href="#pool" className="tombol tombol-garis !bg-black hover:!bg-[#1f2326]">
              See the pool
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
