"use client";

// Feature 4: many issuers for one stock. Every issuer's token of a stock is shown side by side,
// with what the pool holds of each and what the official list says about it.
// - Each stock card is Magic UI "Magic Card" (MIT) https://magicui.design/docs/components/magic-card
// - The issuer's state is Kibo UI "Status" (MIT) https://www.kibo-ui.com/components/status
// - Gaps (a confirmed issuer the pool doesn't hold, one stock on two feeds) use Kibo UI "Banner"
//   (MIT) https://www.kibo-ui.com/components/banner
// All recolored to the Balong palette.
import { CircleCheck, TriangleAlert } from "lucide-react";
import { useMemo } from "react";
import { usePool } from "@/components/pool-provider";
import { useRegistry } from "@/components/registry-provider";
import { TokenIcon } from "@/components/token-icon";
import { Banner, BannerIcon, BannerTitle } from "@/components/ui/banner";
import { MagicCard } from "@/components/ui/magic-card";
import { Status, StatusIndicator, type StatusTone } from "@/components/ui/status";
import type { DemoStock } from "@/lib/demo-data";
import { groupIssuers, isSwappable, type IssuerToken, type StockGroup } from "@/lib/issuers";
import { demoPool } from "@/lib/pool";
import { formatAmount } from "@/lib/quote";
import { cn } from "@/lib/utils";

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
    <section id="issuers" aria-labelledby="issuers-title" className="mx-auto max-w-[1120px] px-5 py-16">
      <h2 id="issuers-title" className="text-[26px] font-semibold tracking-tight">
        Every issuer, side by side
      </h2>
      <p className="mt-2 max-w-[62ch] text-[15px] text-tinta-lembut">
        The same stock can come from more than one issuer. The pool lists every issuer&apos;s token of a stock on that
        stock&apos;s one price feed, so they all swap at the same price and share the same USDC. Pick the issuer you
        want in the swap.
      </p>
      {pool?.status === "loading" && (
        <p role="status" className="mt-8 text-[15px] text-tinta-lembut">
          Reading the pool…
        </p>
      )}
      {pool?.status === "error" && (
        <p role="alert" className="mt-8 rounded-[16px] bg-turun/10 p-4 text-[15px] text-turun">
          The pool could not be read, so the issuers can&apos;t be compared right now.
        </p>
      )}
      {groups.length > 0 && (
        <>
          <p className="mt-4 text-[13px] text-tinta-lembut">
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
          <ul className="mt-6 grid gap-4 md:grid-cols-3" aria-label="Stocks and their issuers">
            {groups.map((g) => (
              <li key={g.ticker} className="rounded-[24px]">
                <StockCard group={g} usdcDecimals={state?.usdcDecimals ?? 6} />
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

function StockCard({ group: g, usdcDecimals }: { group: StockGroup; usdcDecimals: number }) {
  const swappable = g.tokens.filter(isSwappable).length;
  const named = g.tokens.filter((t) => t.issuer !== UNKNOWN).length;
  const flagged = g.tokens.length - named;
  return (
    <MagicCard className="h-full rounded-[24px] p-5" aria-label={`${g.name} issuers`}>
      <div className="flex items-center gap-3">
        <TokenIcon symbol={g.ticker} className="size-10" />
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{g.name}</p>
          <p className="text-[13px] text-tinta-lembut">
            {g.ticker} · {named === 1 ? "1 issuer" : `${named} issuers`} in the pool
            {flagged > 0 && `, ${flagged} flagged`}
          </p>
        </div>
        {g.price !== null && (
          <p className="angka text-right text-[15px] font-medium">
            {usd2.format(Number(g.price) / 10 ** g.feedDecimals)}
          </p>
        )}
      </div>

      {g.tokens.length > 0 && (
        <div
          role="img"
          aria-label={`Pool value split: ${g.tokens.map((t) => `${t.symbol} ${pct(t.share)}`).join(", ")}`}
          className="mt-4 flex h-2 overflow-hidden rounded-full bg-kabut"
        >
          {g.tokens.map((t, i) => (
            <span
              key={t.symbol}
              className={cn("h-full transition-[width] duration-700", i % 2 === 0 ? "bg-lumut" : "bg-koi")}
              style={{ width: `${t.share}%` }}
            />
          ))}
        </div>
      )}

      <ul className="mt-4 space-y-2" aria-label={`${g.ticker} issuer tokens`}>
        {g.tokens.map((t, i) => {
          const s = stateLabel(t);
          return (
            <li key={t.address} className="rounded-[14px] bg-kabut px-3 py-2.5 text-[13px]">
              <div className="flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className={cn("size-2 shrink-0 rounded-full", i % 2 === 0 ? "bg-lumut" : "bg-koi")}
                />
                <span className="text-[15px] font-medium">{t.symbol}</span>
                <span className="min-w-0 flex-1 truncate text-tinta-lembut">{t.issuer}</span>
                <Status tone={s.tone} className="px-2 py-0.5 text-[12px]">
                  <StatusIndicator />
                  {s.label}
                </Status>
              </div>
              <p className="angka mt-1 pl-4 text-tinta-lembut">
                {formatAmount(t.reserve, t.tokenDecimals, 2)} in pool
                {t.priceOk && ` · ${usd0.format(Number(t.valueUsdc) / 10 ** usdcDecimals)} (${pct(t.share)})`}
              </p>
            </li>
          );
        })}
      </ul>

      <div className="mt-4 space-y-2">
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
          <Banner tone="info">
            <BannerIcon icon={CircleCheck} />
            <BannerTitle>
              {swappable === g.tokens.length
                ? `Every issuer of ${g.ticker} can be swapped at one price.`
                : `${swappable} of ${g.tokens.length} issuers of ${g.ticker} can be swapped now.`}
            </BannerTitle>
          </Banner>
        )}
      </div>
    </MagicCard>
  );
}
