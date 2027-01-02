"use client";

// Feature 4: many issuers for one stock. Every issuer's token of a stock is shown side by side,
// with what the pool holds of each and what the official list says about it.
// Landing form: one wide line per stock with its issuers in columns, like a comparison table (seen on
// xstocks.fi, only looked at).
// - The issuer's state is Kibo UI "Status" (MIT) https://www.kibo-ui.com/components/status
// - Gaps (a confirmed issuer the pool doesn't hold, one stock on two feeds) use Kibo UI "Banner"
//   (MIT) https://www.kibo-ui.com/components/banner
// All recolored to the Balong palette.
import { CircleCheck, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";
import { usePool } from "@/components/pool-provider";
import { useRegistry } from "@/components/registry-provider";
import { Banner, BannerIcon, BannerTitle } from "@/components/ui/banner";
import { Status, StatusIndicator, type StatusTone } from "@/components/ui/status";
import type { DemoStock } from "@/lib/demo-data";
import { groupIssuers, isSwappable, type IssuerToken, type StockGroup } from "@/lib/issuers";
import { demoPool } from "@/lib/pool";
import { formatAmount } from "@/lib/quote";
import { stockColor } from "@/lib/stock-colors";
import { swapHref } from "@/lib/swap-url";

const usd0 = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const usd2 = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const pct = (n: number) => `${Number.isInteger(n) ? n : n.toFixed(1)}%`;
const UNKNOWN = "Unknown issuer";

function stateLabel(t: IssuerToken): { label: string; tone: StatusTone } {
  if (!t.listed) return { label: "Paused", tone: "off" };
  if (!t.priceOk) return { label: "No price", tone: "alert" };
  switch (t.state) {
    case null:
      return { label: "In pool", tone: "ok" };
    case "tradable":
      return { label: "Tradable", tone: "ok" };
    case "look-alike":
      return { label: "Look-alike", tone: "alert" };
    case "unconfirmed":
      return { label: "Not confirmed", tone: "alert" };
    default:
      return { label: "Paused", tone: "off" };
  }
}

export function IssuerCompare({ stocks }: { stocks: DemoStock[] }) {
  const shared = usePool();
  const registry = useRegistry();
  const pool = shared?.pool;
  const state = pool?.status === "ready" ? pool.state : pool ? null : demoPool(stocks);
  const rows = registry && registry.status === "ready" && !registry.listMissing ? registry.rows : null;
  const groups = useMemo(() => (state ? groupIssuers(stocks, state, rows) : []), [stocks, state, rows]);
  const issuerCount = new Set(groups.flatMap((g) => g.tokens.filter((t) => t.issuer !== UNKNOWN).map((t) => t.issuer)))
    .size;

  return (
    <section id="issuers" aria-labelledby="issuers-title" className="bg-black text-white">
      <div className="mx-auto max-w-[1240px] px-5 py-16 md:py-22">
      <h2 id="issuers-title" className="judul-besar max-w-[14ch]">
        Any issuer, same price
      </h2>
      <p className="teks mt-6 max-w-[58ch] text-tinta-lembut">
        One stock can come from more than one issuer. All of its tokens use the same price feed and the same USDC, so you
        pick the issuer you want and nothing else changes.
      </p>
      {pool?.status === "loading" && (
        <p role="status" className="teks mt-12 text-tinta-lembut">
          Reading the pool…
        </p>
      )}
      {pool?.status === "error" && (
        <p role="alert" className="mt-12 rounded-[20px] bg-turun/15 p-5 text-[16px] text-turun">
          The pool could not be read, so the issuers can&apos;t be compared right now.
        </p>
      )}
      {groups.length > 0 && (
        <>
          <p className="mt-3 text-[16px] text-tinta-lembut">
            {groups.length} stocks, {issuerCount} issuers
            {rows
              ? registry?.source === "asli"
                ? ", checked against the official list"
                : ", checked against the sample list"
              : registry?.listMissing
                ? ", official list not set up"
                : ""}
            .
          </p>
          <ul className="mt-10 md:mt-14" aria-label="Stocks and their issuers">
            {groups.map((g) => (
              <li key={g.ticker} className="border-t border-garis py-8 md:py-10">
                <StockLine group={g} usdcDecimals={state?.usdcDecimals ?? 6} />
              </li>
            ))}
          </ul>
        </>
      )}
      </div>
    </section>
  );
}

function StockLine({ group: g, usdcDecimals }: { group: StockGroup; usdcDecimals: number }) {
  const swappable = g.tokens.filter(isSwappable).length;
  const named = g.tokens.filter((t) => t.issuer !== UNKNOWN).length;
  const flagged = g.tokens.length - named;
  const color = stockColor(g.ticker);
  // The same colour, lighter for every next issuer.
  const shade = (i: number) => (i === 0 ? color : `color-mix(in srgb, ${color} ${Math.max(25, 75 - i * 25)}%, white)`);
  return (
    <div className="grid gap-x-10 gap-y-8 lg:grid-cols-[300px_minmax(0,1fr)]">
      <div className="flex items-end justify-between gap-4 lg:block">
        <div>
          <h3 className="judul">{g.name}</h3>
          <p className="mt-1 text-[16px] text-tinta-lembut">
            {named === 1 ? "1 issuer" : `${named} issuers`} in the pool
            {flagged > 0 && `, ${flagged} flagged`}
          </p>
        </div>
        {g.price !== null && (
          <p className="angka angka-besar text-[32px] leading-none tracking-[-0.04em] lg:mt-6">
            {usd2.format(Number(g.price) / 10 ** g.feedDecimals)}
          </p>
        )}
      </div>

      <div>
        {g.tokens.length > 0 && (
          <div
            role="img"
            aria-label={`Pool value split: ${g.tokens.map((t) => `${t.symbol} ${pct(t.share)}`).join(", ")}`}
            className="flex h-3 gap-0.5 overflow-hidden rounded-full"
          >
            {g.tokens.map((t, i) => (
              <span
                key={t.symbol}
                className="h-full transition-[width] duration-700"
                style={{ width: `${t.share}%`, background: shade(i) }}
              />
            ))}
          </div>
        )}
        <ul className="mt-6 grid grid-cols-2 gap-x-5 gap-y-8 sm:gap-x-10" aria-label={`${g.ticker} issuer tokens`}>
          {g.tokens.map((t, i) => {
            const s = stateLabel(t);
            return (
              <li key={t.address}>
                <div className="flex flex-wrap items-center gap-3">
                  <span aria-hidden="true" className="size-3 shrink-0 rounded-full" style={{ background: shade(i) }} />
                  <span className="judul-kecil">{t.symbol}</span>
                  <Status tone={s.tone} className="sm:ml-auto">
                    <StatusIndicator />
                    {s.label}
                  </Status>
                </div>
                <p className="mt-3 text-[16px] text-tinta-lembut">{t.issuer}</p>
                <p className="angka text-[16px] text-tinta-lembut">
                  {formatAmount(t.reserve, t.tokenDecimals, 2)} in pool
                  {t.priceOk && `, ${usd0.format(Number(t.valueUsdc) / 10 ** usdcDecimals)} (${pct(t.share)})`}
                </p>
                {isSwappable(t) && (
                  <Link href={swapHref(t.symbol)} className="tombol tombol-garis tombol-kecil mt-4">
                    Swap {t.symbol}
                  </Link>
                )}
              </li>
            );
          })}
        </ul>

        <div className="mt-6 space-y-2">
          {g.warnings.map((w) => (
            <Banner key={w} tone="warn" role="alert">
              <BannerIcon icon={TriangleAlert} />
              <BannerTitle>{w}</BannerTitle>
            </Banner>
          ))}
          {g.missing.map((m) => (
            <Banner key={m.symbol} tone="warn">
              <BannerIcon icon={TriangleAlert} />
              <BannerTitle>
                {m.issuer}&apos;s {m.symbol} is confirmed but not in the pool yet.
              </BannerTitle>
            </Banner>
          ))}
          {g.warnings.length === 0 && g.missing.length === 0 && swappable > 0 && (
            <p className="flex items-center gap-2 text-[14px] text-tinta-lembut">
              <CircleCheck className="size-4 shrink-0" aria-hidden="true" />
              {swappable === g.tokens.length
                ? `Every issuer of ${g.ticker} can be swapped at one price.`
                : `${swappable} of ${g.tokens.length} issuers of ${g.ticker} can be swapped now.`}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
