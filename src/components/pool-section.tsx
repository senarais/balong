"use client";

// Feature 2: one shared pool for many stocks.
// Landing form: the pool is drawn as one tank. The USDC everyone shares is the big block, and each stock
// token is a block in its stock's colour, as large as its value. Seen on app.uniswap.org (coloured pieces
// that end up in one pool), only looked at.
import { usePool } from "@/components/pool-provider";
import { summarizePool, type PoolRow, type PoolState } from "@/lib/pool";
import { formatAmount } from "@/lib/quote";
import { stockColor, USDC_COLOR } from "@/lib/stock-colors";

const usd0 = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const usdText = (units: bigint, decimals: number) => usd0.format(Number(units) / 10 ** decimals);

export function PoolSection() {
  const shared = usePool();
  return (
    <section id="pool" aria-labelledby="pool-title" className="terang bg-white">
      <div className="mx-auto max-w-[1240px] px-5 py-16 md:py-22">
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-end">
          <h2 id="pool-title" className="judul-besar max-w-[13ch]">
            One reserve pays every seller
          </h2>
          <p className="teks text-tinta-lembut">
            USDC that comes in for NVIDIA can pay out someone selling Tesla. Liquidity is never split stock by stock.
          </p>
        </div>
        {shared && (
          <div className="mt-10 md:mt-14">
            {shared.pool.status === "loading" && (
              <p role="status" className="teks rounded-[20px] bg-kabut p-8 text-tinta-lembut">
                Reading the pool from the contract…
              </p>
            )}
            {shared.pool.status === "error" && (
              <div role="alert" className="rounded-[20px] bg-kabut p-8 text-[16px]">
                <p className="judul-kecil">Couldn&apos;t read the pool.</p>
                <p className="mt-2 break-words text-tinta-lembut">{shared.pool.message}</p>
                <p className="mt-1 text-tinta-lembut">No numbers are shown rather than made-up ones. Demo mode still works.</p>
                <button type="button" onClick={shared.reload} className="tombol tombol-isi mt-6">
                  Try again
                </button>
              </div>
            )}
            {shared.pool.status === "ready" && <Tank state={shared.pool.state} isDemo={shared.mode === "contoh"} />}
          </div>
        )}
      </div>
    </section>
  );
}

/** Small blocks keep enough room for their label, so the drawing is "about" the value, not exact. */
const SMALLEST = 0.14;
const share = (parts: number[]): number[] => {
  const total = parts.reduce((a, b) => a + b, 0);
  const kept = parts.map((p) => Math.max(total > 0 ? p / total : 0, SMALLEST));
  const sum = kept.reduce((a, b) => a + b, 0);
  return kept.map((k) => k / sum);
};

type Tile = { row: PoolRow; along: number; size: number; across: number; part: number };

/** One strip per stock, cut into one piece per issuer. */
function tiles(rows: PoolRow[]): Tile[] {
  const stocks = [...new Set(rows.map((r) => r.ticker))].map((ticker) => rows.filter((r) => r.ticker === ticker));
  const sizes = share(stocks.map((s) => s.reduce((a, r) => a + Number(r.valueUsdc), 0)));
  let along = 0;
  return stocks.flatMap((stock, i) => {
    const parts = share(stock.map((r) => Number(r.valueUsdc)));
    let across = 0;
    const cut = stock.map((row, j) => {
      const tile = { row, along, size: sizes[i], across, part: parts[j] };
      across += parts[j];
      return tile;
    });
    along += sizes[i];
    return cut;
  });
}

function Tank({ state, isDemo }: { state: PoolState; isDemo: boolean }) {
  const summary = summarizePool(state);
  const dec = state.usdcDecimals;
  const usdcShare = Math.round(summary.usdcShare);
  return (
    <>
      <p className="sr-only" aria-live="polite">
        Pool total {usdText(summary.totalUsdc, dec)}. USDC is {usdcShare}% of the pool.
      </p>
      <div
        className="tangki"
        style={{ "--usdc": `${Math.min(70, Math.max(30, summary.usdcShare))}%` } as React.CSSProperties}
      >
        <div className="tangki-usdc text-white" style={{ background: USDC_COLOR }}>
          <p className="judul-kecil">USDC</p>
          <div>
            <p className="angka angka-besar text-[clamp(48px,6vw,84px)] leading-none tracking-[-0.05em]">
              {usdText(state.usdcReserve, dec)}
            </p>
            <p className="mt-3 max-w-[30ch] text-[16px] leading-normal">{usdcShare}% of the pool, shared by every stock</p>
          </div>
        </div>
        <ul className="tangki-saham" aria-label="Stock tokens in the pool">
          {tiles(summary.rows).map(({ row, along, size, across, part }) => (
            <li
              key={row.symbol}
              style={
                {
                  "--along": `${along * 100}%`,
                  "--size": `${size * 100}%`,
                  "--across": `${across * 100}%`,
                  "--part": `${part * 100}%`,
                } as React.CSSProperties
              }
            >
              <div
                className="flex h-full flex-col justify-between gap-2 overflow-hidden p-4 text-[14px] leading-snug text-black md:p-5"
                style={{ background: row.priceOk && row.listed ? stockColor(row.ticker) : "var(--garis)" }}
              >
                <p>
                  <span className="judul-kecil block">{row.symbol}</span>
                  {row.issuer}
                  {!row.listed && ", unlisted"}
                </p>
                <p className="angka">
                  <span className="block text-[18px] font-semibold">
                    {row.priceOk ? usdText(row.valueUsdc, dec) : "no price"}
                  </span>
                  <span className="block">{formatAmount(row.reserve, row.tokenDecimals, 2)} in pool</span>
                </p>
              </div>
            </li>
          ))}
        </ul>
      </div>
      <div className="mt-8 flex flex-col gap-6 text-[16px] sm:flex-row sm:justify-between">
        <dl className="grid grid-cols-2 gap-x-6 sm:flex sm:gap-x-10">
        <div>
          <dt className="text-tinta-lembut">Total value</dt>
          <dd className="angka angka-besar mt-1 text-[30px] leading-none sm:text-[40px] tracking-[-0.04em]">{usdText(summary.totalUsdc, dec)}</dd>
        </div>
        <div>
          <dt className="text-tinta-lembut">Swap fees earned</dt>
          <dd className="angka angka-besar mt-1 text-[30px] leading-none sm:text-[40px] tracking-[-0.04em]">
            {formatAmount(state.feesUsdc, dec, 2)} USDC
          </dd>
        </div>
        </dl>
        <div className="flex flex-col items-start gap-3 sm:items-end sm:text-right">
          <p className="max-w-[36ch] text-tinta-lembut">Fees stay in the pool and raise the value of every pool share.</p>
          <span className="rounded-full bg-kabut px-3 py-1 text-[14px] font-semibold">
            {isDemo ? "Sample reserves" : "From the contract"}
          </span>
        </div>
      </div>
    </>
  );
}
