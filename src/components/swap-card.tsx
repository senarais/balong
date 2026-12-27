"use client";

// Form follows 21st.dev "Swap Ticket" by ssychui (MIT) https://21st.dev/@ssychui/components/swap-ticket
// (its source needs a 21st.dev account, so the card is rebuilt here following its shape:
// two amount boxes, a flip button between them, a torn ticket edge, then the details).
// The beam while a swap runs is Magic UI "Border Beam" (MIT).
import { ArrowDownUp, Check } from "lucide-react";
import { useMemo, useState } from "react";
import { usePool } from "@/components/pool-provider";
import { useRegistry } from "@/components/registry-provider";
import { BorderBeam } from "@/components/ui/border-beam";
import { TokenIcon } from "@/components/token-icon";
import type { DemoStock } from "@/lib/demo-data";
import type { ModeName } from "@/lib/mode";
import { availableOut } from "@/lib/pool";
import {
  STOCK_DECIMALS,
  USDC_DECIMALS,
  formatAmount,
  minOut,
  parseAmount,
  priceToFeed,
  quoteStockToUsdc,
  quoteUsdcToStock,
} from "@/lib/quote";
import { cn } from "@/lib/utils";

const SLIPPAGE_BPS = 50n; // 0.5%
const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const START_USDC = 10_000n * 10n ** BigInt(USDC_DECIMALS);

type Token = { symbol: string; issuer: string; ticker: string; price: bigint };
type Receipt = { paid: string; got: string; fee: string };

export function SwapCard({ stocks, mode }: { stocks: DemoStock[]; mode: ModeName }) {
  const registry = useRegistry();
  const allowed = registry?.tradable ?? null;
  const tokens: Token[] = useMemo(
    () =>
      stocks
        .flatMap((s) =>
          s.tokens.map((t) => ({ symbol: t.symbol, issuer: t.issuer, ticker: s.ticker, price: priceToFeed(s.price) })),
        )
        // Only tokens the official list confirms at the pool's address are offered (feature 3).
        .filter((t) => !allowed || allowed.has(t.symbol)),
    [stocks, allowed],
  );
  if (tokens.length === 0) return <NoTokens waiting={registry?.status === "loading"} />;
  return <SwapCardBody tokens={tokens} mode={mode} />;
}

function NoTokens({ waiting }: { waiting: boolean }) {
  return (
    <div className="w-full max-w-[440px] rounded-[24px] border border-garis bg-permukaan p-6 text-[15px]">
      <h2 className="text-[17px] font-semibold">Swap</h2>
      <p className="mt-2 text-tinta-lembut" role="status">
        {waiting
          ? "Checking the official stock list…"
          : "No confirmed stock token is tradable right now. The official list and the pool have to agree on a token before it can be swapped."}
      </p>
    </div>
  );
}

function SwapCardBody({ tokens, mode }: { tokens: Token[]; mode: ModeName }) {
  const [buying, setBuying] = useState(true);
  const [symbol, setSymbol] = useState(tokens[0]?.symbol ?? "");
  const [amountText, setAmountText] = useState("");
  const [balances, setBalances] = useState<Record<string, bigint>>({ USDC: START_USDC });
  const [busy, setBusy] = useState(false);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const shared = usePool();
  const poolState = shared?.pool.status === "ready" ? shared.pool.state : null;

  const token = tokens.find((t) => t.symbol === symbol) ?? tokens[0];
  const inSymbol = buying ? "USDC" : token.symbol;
  const outSymbol = buying ? token.symbol : "USDC";
  const inDecimals = buying ? USDC_DECIMALS : STOCK_DECIMALS;
  const outDecimals = buying ? STOCK_DECIMALS : USDC_DECIMALS;

  const amountIn = parseAmount(amountText, inDecimals);
  const quote = amountIn ? (buying ? quoteUsdcToStock(amountIn, token.price) : quoteStockToUsdc(amountIn, token.price)) : null;
  const balanceIn = balances[inSymbol] ?? 0n;
  const isDemo = mode === "contoh";

  let problem: string | null = null;
  if (!isDemo) problem = "Wallet connection comes next";
  else if (amountText !== "" && amountIn === null) problem = "Enter a valid amount";
  else if (!amountIn) problem = "Enter an amount";
  else if (amountIn > balanceIn) problem = `Not enough ${inSymbol}`;
  else if (!quote || quote.amountOut === 0n) problem = "Amount too small";
  else if (poolState && quote.amountOut > availableOut(poolState, buying, token.symbol))
    problem = `Not enough ${outSymbol} in the pool`;

  function flip() {
    setBuying((b) => !b);
    setAmountText("");
    setReceipt(null);
  }

  function swap() {
    if (problem || !amountIn || !quote) return;
    setBusy(true);
    setReceipt(null);
    // Demo mode: no chain call, the same math as the contract runs locally, and the swap is booked
    // into the one shared pool that the pool view shows.
    window.setTimeout(() => {
      shared?.recordSwap({ buying, symbol: token.symbol, amountIn, amountOut: quote.amountOut, feeUsdc: quote.feeUsdc });
      setBalances((prev) => ({
        ...prev,
        [inSymbol]: (prev[inSymbol] ?? 0n) - amountIn,
        [outSymbol]: (prev[outSymbol] ?? 0n) + quote.amountOut,
      }));
      setReceipt({
        paid: `${formatAmount(amountIn, inDecimals, 4)} ${inSymbol}`,
        got: `${formatAmount(quote.amountOut, outDecimals, 6)} ${outSymbol}`,
        fee: `${formatAmount(quote.feeUsdc, USDC_DECIMALS, 4)} USDC`,
      });
      setAmountText("");
      setBusy(false);
    }, 1200);
  }

  const priceText = `1 ${token.symbol} = ${usd.format(Number(token.price) / 1e8)}`;

  return (
    <div className="relative w-full max-w-[440px] overflow-hidden rounded-[24px] border border-garis bg-permukaan p-3 shadow-[0_12px_40px_-12px_rgb(14_43_39/0.18)]">
      {busy && <BorderBeam size={90} duration={2.4} borderWidth={2} />}
      <div className="flex items-center justify-between px-2 pt-1 pb-3">
        <h2 className="text-[17px] font-semibold">Swap</h2>
        <span className="text-[13px] text-tinta-lembut">Slippage 0.5%</span>
      </div>

      <AmountBox
        label="You pay"
        balance={`${formatAmount(balanceIn, inDecimals, 4)} ${inSymbol}`}
        onMax={() => setAmountText(formatAmount(balanceIn, inDecimals, inDecimals).replaceAll(",", ""))}
      >
        <input
          aria-label={`Amount of ${inSymbol} to pay`}
          inputMode="decimal"
          placeholder="0"
          value={amountText}
          onChange={(e) => {
            setAmountText(e.target.value.replace(",", "."));
            setReceipt(null);
          }}
          className="angka w-full min-w-0 bg-transparent text-[32px] leading-none font-medium outline-none focus-visible:outline-none placeholder:text-tinta-lembut/50"
        />
        {buying ? <UsdcChip /> : <StockSelect tokens={tokens} value={token.symbol} onChange={setSymbol} />}
      </AmountBox>

      <div className="relative z-10 -my-3 flex justify-center">
        <button
          type="button"
          onClick={flip}
          aria-label="Switch pay and receive"
          className="grid size-10 cursor-pointer place-items-center rounded-[14px] border-4 border-permukaan bg-riak text-lumut-tua transition hover:bg-lumut hover:text-white"
        >
          <ArrowDownUp className="size-4" />
        </button>
      </div>

      <AmountBox label="You receive" balance={`${formatAmount(balances[outSymbol] ?? 0n, outDecimals, 4)} ${outSymbol}`}>
        <output aria-live="polite" className="angka w-full min-w-0 truncate text-[32px] leading-none font-medium">
          {quote ? formatAmount(quote.amountOut, outDecimals, buying ? 6 : 2) : <span className="text-tinta-lembut/50">0</span>}
        </output>
        {buying ? <StockSelect tokens={tokens} value={token.symbol} onChange={setSymbol} /> : <UsdcChip />}
      </AmountBox>

      {/* torn ticket edge */}
      <div aria-hidden="true" className="relative my-4 h-4">
        <span className="absolute top-0 -left-5 size-4 rounded-full border border-garis bg-kabut" />
        <span className="absolute top-1/2 right-2 left-2 border-t-2 border-dashed border-garis" />
        <span className="absolute top-0 -right-5 size-4 rounded-full border border-garis bg-kabut" />
      </div>

      <dl className="space-y-2 px-2 text-[13px]">
        <Row term="Price" value={priceText} />
        <Row term="Issuer" value={token.issuer} />
        <Row term="Pool fee (0.3%)" value={quote ? `${formatAmount(quote.feeUsdc, USDC_DECIMALS, 4)} USDC` : "0 USDC"} />
        <Row
          term="Minimum received"
          value={quote ? `${formatAmount(minOut(quote.amountOut, SLIPPAGE_BPS), outDecimals, buying ? 6 : 2)} ${outSymbol}` : "-"}
        />
      </dl>

      <button
        type="button"
        onClick={swap}
        disabled={Boolean(problem) || busy}
        className="mt-4 h-[52px] w-full cursor-pointer rounded-[14px] bg-lumut text-[17px] font-semibold text-white transition hover:bg-lumut-tua disabled:cursor-not-allowed disabled:bg-riak disabled:text-tinta-lembut"
      >
        {busy ? "Swapping…" : (problem ?? (isDemo ? "Swap (demo)" : "Swap"))}
      </button>

      {receipt && (
        <div role="status" className="mt-3 flex gap-3 rounded-[16px] bg-riak/60 p-3 text-[13px]">
          <Check className="mt-0.5 size-4 shrink-0 text-lumut" aria-hidden="true" />
          <p>
            <span className="font-semibold">Simulated swap done.</span> Paid {receipt.paid}, received {receipt.got}. Fee{" "}
            {receipt.fee} stays in the pool.
          </p>
        </div>
      )}
      {!isDemo && (
        <p className="mt-3 px-2 text-[13px] text-tinta-lembut">
          Live swaps need a connected wallet, which is the next feature. Demo mode lets you try it now.
        </p>
      )}
    </div>
  );
}

function AmountBox({
  label,
  balance,
  onMax,
  children,
}: {
  label: string;
  balance: string;
  onMax?: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-[16px] bg-kabut p-4 ring-lumut/50 focus-within:ring-2">
      <div className="flex items-center justify-between text-[13px] text-tinta-lembut">
        <span>{label}</span>
        <span className="angka">
          Balance {balance}
          {onMax && (
            <button type="button" onClick={onMax} className="ml-2 cursor-pointer font-medium text-lumut hover:underline">
              Max
            </button>
          )}
        </span>
      </div>
      <div className="mt-3 flex items-center gap-3">{children}</div>
    </div>
  );
}

function UsdcChip() {
  return (
    <span className="inline-flex h-10 shrink-0 items-center gap-2 rounded-full border border-garis bg-permukaan pr-3 pl-1.5 font-medium">
      <TokenIcon symbol="USDC" className="size-7 text-[8px]" />
      USDC
    </span>
  );
}

function StockSelect({ tokens, value, onChange }: { tokens: Token[]; value: string; onChange: (v: string) => void }) {
  return (
    <span className="relative inline-flex h-10 shrink-0 items-center rounded-full border border-garis bg-permukaan pr-2 pl-1.5">
      <TokenIcon symbol={value} className="size-7" />
      <select
        aria-label="Stock token"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={cn("cursor-pointer appearance-none bg-transparent py-1 pr-5 pl-2 font-medium outline-none")}
      >
        {tokens.map((t) => (
          <option key={t.symbol} value={t.symbol}>
            {t.symbol}
          </option>
        ))}
      </select>
      <span aria-hidden="true" className="pointer-events-none absolute right-3 text-[11px] text-tinta-lembut">
        ▾
      </span>
    </span>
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
