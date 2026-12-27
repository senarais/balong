"use client";

// Feature 2: one shared pool for many stocks.
// - The flow picture uses Magic UI "Animated Beam" (MIT): USDC flows into one pool, and every
//   stock token is served from that same pool.
// - The pool card is Magic UI "Magic Card" (MIT) with Magic UI "Animated Circular Progress Bar"
//   (MIT) for the USDC side of the pool, all recolored to the Balong palette.
import { createRef, useMemo, useRef, type RefObject } from "react";
import { RotateCw } from "lucide-react";
import { Logo } from "@/components/logo";
import { usePool } from "@/components/pool-provider";
import { TokenIcon } from "@/components/token-icon";
import { AnimatedBeam } from "@/components/ui/animated-beam";
import { AnimatedCircularProgressBar } from "@/components/ui/animated-circular-progress-bar";
import { MagicCard } from "@/components/ui/magic-card";
import { summarizePool, type PoolState } from "@/lib/pool";
import { formatAmount } from "@/lib/quote";
import { cn } from "@/lib/utils";

const usd0 = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const usdText = (units: bigint, decimals: number) => usd0.format(Number(units) / 10 ** decimals);

export function PoolSection({ symbols }: { symbols: string[] }) {
  return (
    <section id="pool" aria-labelledby="pool-title" className="mx-auto max-w-[1120px] px-5 pt-24">
      <div className="grid items-start gap-10 md:grid-cols-[1fr_440px]">
        <div>
          <h2 id="pool-title" className="text-[26px] font-semibold tracking-tight">
            One pool, every stock
          </h2>
          <p className="mt-2 max-w-[48ch] text-[15px] text-tinta-lembut">
            Every stock and every issuer&apos;s token trades against the same USDC reserve. USDC that comes in for
            NVIDIA can pay out someone selling Tesla, so liquidity is never split stock by stock.
          </p>
          <PoolFlow symbols={symbols} />
        </div>
        <PoolCard />
      </div>
    </section>
  );
}

function PoolFlow({ symbols }: { symbols: string[] }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const usdcRef = useRef<HTMLDivElement>(null);
  const poolRef = useRef<HTMLDivElement>(null);
  const tokenRefs = useMemo(() => symbols.map(() => createRef<HTMLDivElement>()), [symbols]);

  return (
    <figure className="mt-8">
      <div
        ref={containerRef}
        className="relative grid grid-cols-[auto_1fr_auto_1fr_auto] items-center rounded-[24px] border border-garis bg-permukaan px-4 py-6 sm:px-8"
      >
        <Node nodeRef={usdcRef} label="USDC" className="col-start-1">
          <TokenIcon symbol="USDC" className="size-14 text-[13px]" />
        </Node>
        <Node nodeRef={poolRef} label="Balong pool" className="col-start-3">
          <span className="grid size-[72px] place-items-center rounded-full bg-dalam">
            <Logo inverted className="[&>span]:sr-only [&>svg]:size-10" />
          </span>
        </Node>
        <ul className="col-start-5 flex flex-col gap-2">
          {symbols.map((symbol, i) => (
            <li key={symbol}>
              <Node nodeRef={tokenRefs[i]} label={symbol} row>
                <TokenIcon symbol={symbol} className="size-8 text-[10px]" />
              </Node>
            </li>
          ))}
        </ul>
        <AnimatedBeam containerRef={containerRef} fromRef={usdcRef} toRef={poolRef} duration={4} />
        <AnimatedBeam containerRef={containerRef} fromRef={usdcRef} toRef={poolRef} duration={4} delay={2} reverse />
        {tokenRefs.map((ref, i) => (
          <AnimatedBeam
            key={symbols[i]}
            containerRef={containerRef}
            fromRef={poolRef}
            toRef={ref}
            curvature={(i - (symbols.length - 1) / 2) * -6}
            duration={4}
            delay={i * 0.35}
            endXOffset={-14}
          />
        ))}
      </div>
      <figcaption className="mt-3 text-[13px] text-tinta-lembut">
        USDC goes in and out of one reserve; each of the {symbols.length} stock tokens is served from it.
      </figcaption>
    </figure>
  );
}

function Node({
  nodeRef,
  label,
  row = false,
  className,
  children,
}: {
  nodeRef: RefObject<HTMLDivElement | null>;
  label: string;
  row?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("relative z-10 flex items-center gap-2", row ? "flex-row" : "flex-col", className)}>
      <div ref={nodeRef} className="rounded-full bg-permukaan">
        {children}
      </div>
      <span className={cn("text-[13px] font-medium", row ? "angka" : "text-tinta-lembut")}>{label}</span>
    </div>
  );
}

function PoolCard() {
  const shared = usePool();
  if (!shared) return null;
  const { pool, mode, reload } = shared;
  return (
    <MagicCard className="rounded-[24px] p-6">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-[17px] font-semibold">Pool right now</h3>
        {mode === "contoh" ? (
          <span className="rounded-full bg-koi-muda px-2.5 py-1 text-[12px] font-medium text-koi-tua">Sample reserves</span>
        ) : (
          <span className="rounded-full bg-riak px-2.5 py-1 text-[12px] font-medium text-lumut-tua">From the contract</span>
        )}
      </div>
      {pool.status === "loading" && (
        <p role="status" className="mt-6 text-[15px] text-tinta-lembut">
          Reading the pool from the contract…
        </p>
      )}
      {pool.status === "error" && (
        <div role="alert" className="mt-6 rounded-[16px] bg-kabut p-4 text-[13px]">
          <p className="font-semibold text-turun">Couldn&apos;t read the pool.</p>
          <p className="mt-1 break-words text-tinta-lembut">{pool.message}</p>
          <p className="mt-1 text-tinta-lembut">No numbers are shown rather than made-up ones. Demo mode still works.</p>
          <button
            type="button"
            onClick={reload}
            className="mt-3 inline-flex h-10 cursor-pointer items-center gap-2 rounded-[14px] border border-garis bg-permukaan px-3 font-medium hover:bg-riak"
          >
            <RotateCw className="size-4" aria-hidden="true" /> Try again
          </button>
        </div>
      )}
      {pool.status === "ready" && <PoolNumbers state={pool.state} />}
    </MagicCard>
  );
}

function PoolNumbers({ state }: { state: PoolState }) {
  const summary = summarizePool(state);
  const dec = state.usdcDecimals;
  const usdcShare = Math.round(summary.usdcShare);
  return (
    <>
      <p className="sr-only" aria-live="polite">
        Pool total {usdText(summary.totalUsdc, dec)}. USDC is {usdcShare}% of the pool.
      </p>
      <div className="mt-5 flex items-center gap-5">
        <div role="img" aria-label={`USDC is ${usdcShare}% of the pool`} className="relative shrink-0">
          <AnimatedCircularProgressBar
            value={usdcShare}
            gaugePrimaryColor="var(--lumut)"
            gaugeSecondaryColor="var(--riak)"
            className="size-[104px] text-[20px] text-tinta"
          />
        </div>
        <div className="min-w-0">
          <p className="text-[13px] text-tinta-lembut">Total value</p>
          <p className="angka text-[26px] font-semibold">{usdText(summary.totalUsdc, dec)}</p>
          <p className="angka mt-1 text-[13px] text-tinta-lembut">
            <span className="font-medium text-tinta">{usdText(state.usdcReserve, dec)}</span> USDC side ({usdcShare}%),
            shared by every stock
          </p>
        </div>
      </div>

      <ul className="mt-6 space-y-3" aria-label="Stock tokens in the pool">
        {summary.rows.map((row) => (
          <li key={row.symbol}>
            <div className="flex items-center gap-3 text-[13px]">
              <TokenIcon symbol={row.symbol} className="size-8 text-[10px]" />
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-2">
                  <span className="text-[15px] font-medium">{row.symbol}</span>
                  <span className="text-tinta-lembut">{row.issuer}</span>
                  {!row.listed && <span className="rounded-full bg-kabut px-2 text-[11px]">unlisted</span>}
                </p>
                <p className="angka text-tinta-lembut">{formatAmount(row.reserve, row.tokenDecimals, 2)} in pool</p>
              </div>
              <p className="angka text-right font-medium">
                {row.priceOk ? usdText(row.valueUsdc, dec) : <span className="text-turun">no price</span>}
              </p>
            </div>
            <div aria-hidden="true" className="mt-2 ml-11 h-1.5 rounded-full bg-kabut">
              <div
                className="h-full rounded-full bg-lumut/70 transition-[width] duration-700"
                style={{ width: `${Math.min(100, row.share)}%` }}
              />
            </div>
          </li>
        ))}
      </ul>

      <p className="angka mt-5 border-t border-garis pt-4 text-[13px] text-tinta-lembut">
        Swap fees earned: <span className="font-medium text-tinta">{formatAmount(state.feesUsdc, dec, 2)} USDC</span>. They
        stay in the pool and raise the value of every pool share.
      </p>
    </>
  );
}
