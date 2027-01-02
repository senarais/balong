"use client";

// Feature 6: add and withdraw liquidity from the one shared pool.
// Components (all recolored to the Balong palette):
// - Add / Withdraw switch: form of Kibo UI "Pill" (MIT) https://www.kibo-ui.com/components/pill,
//   as a tab list.
// - Asset to add: form of Kibo UI "Choicebox" (MIT) https://www.kibo-ui.com/components/choicebox
//   (card-style radios, native inputs, as in the swap card's issuer picker).
// - Withdraw presets (25%, 50%, 75%, All): Kibo UI "Pill" (MIT), reused.
// - Your position: Magic UI "Magic Card" (MIT) with Magic UI "Number Ticker" (MIT) for its value.
// - Your activity: Magic UI "Animated List" (MIT), newest on top.
// - Beam while a deposit or withdrawal runs: Magic UI "Border Beam" (MIT), reused.
// Demo mode books everything into the shared sample pool and wallet. Live mode (feature 7) sends
// each deposit and withdrawal from the user's own connected wallet.
import { Check, ExternalLink } from "lucide-react";
import { useState } from "react";
import { usePool } from "@/components/pool-provider";
import { TokenIcon } from "@/components/token-icon";
import { AnimatedList } from "@/components/ui/animated-list";
import { BorderBeam } from "@/components/ui/border-beam";
import { MagicCard } from "@/components/ui/magic-card";
import { NumberTicker } from "@/components/ui/number-ticker";
import { Pill } from "@/components/ui/pill";
import { useWallet } from "@/components/wallet-provider";
import {
  SHARE_DECIMALS,
  SHARE_SYMBOL,
  poolValue,
  previewAdd,
  previewRemove,
  shareOfPool,
  valueOfShares,
  type Payout,
} from "@/lib/liquidity";
import type { PoolState } from "@/lib/pool";
import { STOCK_DECIMALS, USDC_DECIMALS, formatAmount, minOut, parseAmount } from "@/lib/quote";
import { cn } from "@/lib/utils";
import { SLIPPAGE_BPS } from "@/lib/wallet";

const usd2 = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 });
const toNumber = (units: bigint, decimals: number) => Number(units) / 10 ** decimals;
const PRESETS = [25n, 50n, 75n, 100n] as const;

type Activity = { id: number; text: string; detail: string };
type Receipt = { text: string; explorer: string | null; ok: boolean };
type Gate = { problem: string | null; action: { label: string; run: () => void } | null };

/**
 * The wallet the liquidity card uses (feature 7): the connected wallet's balances, or the page's
 * sample wallet when no wallet is on the page (tests). `gate` says what must happen before a
 * deposit or withdrawal: connect, switch network, or wait for the balances.
 */
function useLiquidityWallet(): { balances: Record<string, bigint> | null; gate: Gate; live: boolean } {
  const shared = usePool();
  const wallet = useWallet();
  const live = shared?.mode !== "contoh";
  if (!wallet) {
    const balances = live ? null : (shared?.wallet ?? null);
    return { balances, gate: { problem: balances ? null : "Connect a wallet", action: null }, live };
  }
  if (wallet.status !== "connected") return { balances: null, gate: { problem: null, action: { label: "Connect wallet", run: wallet.openPicker } }, live };
  if (wallet.wrongChain)
    return { balances: null, gate: { problem: null, action: { label: `Switch to ${wallet.chainName}`, run: () => void wallet.switchChain() } }, live };
  if (!wallet.balances) return { balances: null, gate: { problem: "Reading your wallet…", action: null }, live };
  return { balances: wallet.balances, gate: { problem: null, action: null }, live };
}

export function LiquiditySection() {
  const shared = usePool();
  const [activity, setActivity] = useState<Activity[]>([]);
  if (!shared) return null;
  const state = shared.pool.status === "ready" ? shared.pool.state : null;
  const log = (text: string, detail: string) => setActivity((a) => [...a, { id: a.length + 1, text, detail }]);
  return (
    <section id="liquidity" aria-labelledby="liquidity-title" className="mx-auto max-w-[1120px] px-5 pt-24">
      <div className="grid items-start gap-10 md:grid-cols-[1fr_440px]">
        <div>
          <h2 id="liquidity-title" className="text-[26px] font-semibold tracking-tight">
            Add liquidity, share the fees
          </h2>
          <p className="mt-2 max-w-[48ch] text-[15px] text-tinta-lembut">
            Put USDC or any listed stock token into the one shared pool and get pool shares ({SHARE_SYMBOL}). Every swap fee
            stays in the pool, so each share is worth a little more after every swap.
          </p>
          <ul className="mt-6 space-y-3 text-[15px]">
            <li className="flex gap-3">
              <span className="mt-2 size-1.5 shrink-0 rounded-full bg-koi" />
              Adding is priced on the whole pool at the feed prices and pays the same 0.3% as a swap, which stays in the pool.
            </li>
            <li className="flex gap-3">
              <span className="mt-2 size-1.5 shrink-0 rounded-full bg-koi" />
              Withdrawing pays your part of every token the pool holds. It needs no price, so it works even when a price is too old
              or the pool is paused.
            </li>
          </ul>
          <Position state={state} activity={activity} />
        </div>
        <LiquidityCard state={state} log={log} />
      </div>
    </section>
  );
}

function sharePrice(state: PoolState): number | null {
  if (state.totalShares === 0n) return 1;
  const pv = poolValue(state);
  if (!pv.ok) return null;
  return toNumber(pv.value, state.usdcDecimals) / toNumber(state.totalShares, SHARE_DECIMALS);
}

function Position({ state, activity }: { state: PoolState | null; activity: Activity[] }) {
  const { balances: wallet, live } = useLiquidityWallet();
  const connected = useWallet();
  const shares = wallet?.[SHARE_SYMBOL] ?? 0n;
  const value = state && wallet ? valueOfShares(state, shares) : null;
  const price = state ? sharePrice(state) : null;
  const pct = state ? shareOfPool(shares, state.totalShares) : 0;
  const valueNumber = value === null ? null : toNumber(value, state?.usdcDecimals ?? USDC_DECIMALS);
  return (
    <MagicCard className="mt-8 rounded-[24px] p-6">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-[17px] font-semibold">Your position</h3>
        {wallet ? (
          live ? (
            <span className="rounded-full bg-riak px-2.5 py-1 text-[12px] font-medium text-lumut-tua">Your wallet</span>
          ) : (
            <span className="rounded-full bg-koi-muda px-2.5 py-1 text-[12px] font-medium text-koi-tua">Sample wallet</span>
          )
        ) : (
          <span className="rounded-full bg-riak px-2.5 py-1 text-[12px] font-medium text-lumut-tua">Needs a wallet</span>
        )}
      </div>
      {!state ? (
        <p className="mt-4 text-[15px] text-tinta-lembut">The pool isn&apos;t read yet.</p>
      ) : (
        <>
          <dl className="mt-5 grid grid-cols-2 gap-4">
            <div>
              <dt className="text-[13px] text-tinta-lembut">Worth now</dt>
              <dd className="angka text-[26px] font-semibold whitespace-nowrap">
                {!wallet ? (
                  "-"
                ) : valueNumber === null ? (
                  <span className="text-[17px] text-turun">no price</span>
                ) : (
                  <>
                    $<NumberTicker value={valueNumber} decimalPlaces={2} className="text-tinta" />
                  </>
                )}
              </dd>
            </div>
            <div>
              <dt className="text-[13px] text-tinta-lembut">Your pool shares</dt>
              <dd className="angka text-[17px] font-medium">
                {wallet ? `${formatAmount(shares, SHARE_DECIMALS, 4)} ${SHARE_SYMBOL}` : "-"}
                {wallet && shares > 0n && <span className="block text-[13px] text-tinta-lembut">{pct.toFixed(4)}% of the pool</span>}
              </dd>
            </div>
            <div>
              <dt className="text-[13px] text-tinta-lembut">One share is worth</dt>
              <dd className="angka text-[15px] font-medium">{price === null ? "no price" : `$${price.toFixed(6)}`}</dd>
            </div>
            <div>
              <dt className="text-[13px] text-tinta-lembut">Shares that exist</dt>
              <dd className="angka text-[15px] font-medium">{formatAmount(state.totalShares, SHARE_DECIMALS, 2)}</dd>
            </div>
          </dl>
          {!wallet && (
            <p className="mt-4 text-[13px] text-tinta-lembut">
              Your own shares show here once you connect a wallet.
              {connected && connected.status !== "connected" && (
                <button type="button" onClick={connected.openPicker} className="ml-1 cursor-pointer font-medium text-lumut hover:underline">
                  Connect wallet
                </button>
              )}
            </p>
          )}
        </>
      )}
      {activity.length > 0 && (
        <div className="mt-6 border-t border-garis pt-4">
          <h4 className="text-[13px] text-tinta-lembut">Your activity (this visit)</h4>
          <AnimatedList delay={300} aria-label="Your liquidity activity" className="mt-3 items-stretch">
            {activity.map((a) => (
              <div key={a.id} className="rounded-[14px] border border-garis bg-permukaan p-3 text-[13px]">
                <p className="font-medium text-tinta">{a.text}</p>
                <p className="angka text-tinta-lembut">{a.detail}</p>
              </div>
            ))}
          </AnimatedList>
        </div>
      )}
    </MagicCard>
  );
}

function LiquidityCard({ state, log }: { state: PoolState | null; log: (text: string, detail: string) => void }) {
  const shared = usePool();
  const [tab, setTab] = useState<"add" | "withdraw">("add");
  const [busy, setBusy] = useState(false);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const wallet = useWallet();
  if (!shared) return null;
  return (
    <div className="relative w-full max-w-[440px] overflow-hidden rounded-[24px] border border-garis bg-permukaan p-3 shadow-[0_12px_40px_-12px_rgb(14_43_39/0.18)]">
      {busy && <BorderBeam size={90} duration={2.4} borderWidth={2} />}
      <div className="flex items-center justify-between gap-3 px-2 pt-1 pb-3">
        <h3 className="text-[17px] font-semibold">Liquidity</h3>
        <div role="tablist" aria-label="Add or withdraw" className="flex gap-1.5">
          {(["add", "withdraw"] as const).map((t) => (
            <Pill
              key={t}
              role="tab"
              id={`liq-tab-${t}`}
              aria-controls={`liq-panel-${t}`}
              aria-selected={tab === t}
              aria-pressed={undefined}
              pressed={tab === t}
              onClick={() => {
                setTab(t);
                setReceipt(null);
              }}
              className="h-8 text-[13px]"
            >
              {t === "add" ? "Add" : "Withdraw"}
            </Pill>
          ))}
        </div>
      </div>
      <div role="tabpanel" id={`liq-panel-${tab}`} aria-labelledby={`liq-tab-${tab}`}>
        {!state ? (
          <p className="px-2 pb-2 text-[15px] text-tinta-lembut">
            {shared.pool.status === "loading" ? "Reading the pool…" : "The pool can't be read right now."}
          </p>
        ) : tab === "add" ? (
          <AddPanel state={state} busy={busy} setBusy={setBusy} setReceipt={setReceipt} log={log} />
        ) : (
          <WithdrawPanel state={state} busy={busy} setBusy={setBusy} setReceipt={setReceipt} log={log} />
        )}
      </div>
      {busy && wallet?.step && (
        <p role="status" className="mt-3 px-2 text-[13px] text-tinta-lembut">
          {wallet.step}
        </p>
      )}
      {receipt &&
        (receipt.ok ? (
          <div role="status" className="mt-3 flex gap-3 rounded-[16px] bg-riak/60 p-3 text-[13px]">
            <Check className="mt-0.5 size-4 shrink-0 text-lumut" aria-hidden="true" />
            <p>
              {receipt.text}
              {receipt.explorer && (
                <a href={receipt.explorer} target="_blank" rel="noreferrer" className="ml-1 inline-flex items-center gap-1 font-medium text-lumut hover:underline">
                  View on Etherscan
                  <ExternalLink aria-hidden="true" className="size-3" />
                </a>
              )}
            </p>
          </div>
        ) : (
          <p role="alert" className="mt-3 rounded-[12px] bg-turun/10 px-3 py-2 text-[13px] text-turun">
            {receipt.text}
          </p>
        ))}
      {shared.mode !== "contoh" && wallet?.status === "connected" && !wallet.wrongChain && (
        <p className="mt-3 px-2 text-[13px] text-tinta-lembut">
          Your wallet asks you to approve the token once, then to confirm. Test tokens only.
        </p>
      )}
    </div>
  );
}

type PanelProps = {
  state: PoolState;
  busy: boolean;
  setBusy: (b: boolean) => void;
  setReceipt: (r: Receipt | null) => void;
  log: (text: string, detail: string) => void;
};

function AddPanel({ state, busy, setBusy, setReceipt, log }: PanelProps) {
  const shared = usePool()!;
  const connected = useWallet();
  const { balances: wallet, gate, live } = useLiquidityWallet();
  const assets = [
    { symbol: "USDC", label: "USD Coin", decimals: state.usdcDecimals },
    ...state.tokens.filter((t) => t.listed).map((t) => ({ symbol: t.symbol, label: t.issuer, decimals: t.tokenDecimals })),
  ];
  const [symbol, setSymbol] = useState("USDC");
  const [amountText, setAmountText] = useState("");
  const asset = assets.find((a) => a.symbol === symbol) ?? assets[0];
  const amount = parseAmount(amountText, asset.decimals);
  const balance = wallet?.[asset.symbol] ?? 0n;
  const preview = amount ? previewAdd(state, asset.symbol, amount) : null;
  const sharesAfter = (wallet?.[SHARE_SYMBOL] ?? 0n) + (preview?.ok ? preview.shares : 0n);
  const totalAfter = state.totalShares + (preview?.ok ? preview.shares : 0n);

  let problem: string | null = null;
  if (preview && !preview.ok) problem = preview.reason;
  else if (gate.problem || gate.action) problem = gate.problem;
  else if (amountText !== "" && amount === null) problem = "Enter a valid amount";
  else if (!amount) problem = "Enter an amount";
  else if (amount > balance) problem = `Not enough ${asset.symbol}`;
  // A stock whose price is too old can't be added even before an amount is typed.
  const token = state.tokens.find((t) => t.symbol === asset.symbol);
  if (!problem && token && !token.priceOk) problem = `${token.ticker} price too old, adding paused`;

  async function addLive(amount: bigint, expected: bigint) {
    if (!connected) return;
    setBusy(true);
    setReceipt(null);
    try {
      const done = await connected.addLiquidity(asset.symbol, amount, minOut(expected, SLIPPAGE_BPS));
      const paid = `${formatAmount(amount, asset.decimals, 4)} ${asset.symbol}`;
      const got = `${formatAmount(done.shares, SHARE_DECIMALS, 4)} ${SHARE_SYMBOL}`;
      setReceipt({ text: `Deposit done. Added ${paid}, got ${got}.`, explorer: done.explorer, ok: true });
      log(`Added ${paid}`, `+${got}`);
      setAmountText("");
    } catch (err) {
      setReceipt({ text: err instanceof Error ? err.message : String(err), explorer: null, ok: false });
    } finally {
      setBusy(false);
    }
  }

  function add() {
    if (gate.action) return gate.action.run();
    if (problem || !amount || !preview?.ok) return;
    if (live) return void addLive(amount, preview.shares);
    setBusy(true);
    setReceipt(null);
    window.setTimeout(() => {
      try {
        const shares = shared.addLiquidity(asset.symbol, amount);
        const paid = `${formatAmount(amount, asset.decimals, 4)} ${asset.symbol}`;
        const got = `${formatAmount(shares, SHARE_DECIMALS, 4)} ${SHARE_SYMBOL}`;
        setReceipt({
          text: `Simulated deposit done. Added ${paid}, got ${got}. Fee ${usd2.format(toNumber(preview.feeUsdc, state.usdcDecimals))} stays in the pool.`,
          explorer: null,
          ok: true,
        });
        log(`Added ${paid}`, `+${got}`);
        setAmountText("");
      } catch (err) {
        setReceipt({ text: err instanceof Error ? err.message : String(err), explorer: null, ok: false });
      }
      setBusy(false);
    }, 900);
  }

  return (
    <>
      <fieldset className="px-1">
        <legend className="px-1 text-[13px] text-tinta-lembut">Token to add</legend>
        <div role="radiogroup" aria-label="Token to add" className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {assets.map((a) => {
            const checked = a.symbol === asset.symbol;
            const t = state.tokens.find((x) => x.symbol === a.symbol);
            const stale = t ? !t.priceOk : false;
            return (
              <label
                key={a.symbol}
                className={cn(
                  "flex cursor-pointer items-center gap-2 rounded-[14px] border p-2.5 transition",
                  checked ? "border-lumut bg-riak/50" : "border-garis bg-permukaan hover:border-lumut/60",
                  "has-focus-visible:ring-2 has-focus-visible:ring-lumut/50",
                )}
              >
                <input
                  type="radio"
                  name="liquidity-asset"
                  value={a.symbol}
                  aria-label={`${a.symbol}, ${a.label}`}
                  checked={checked}
                  onChange={() => {
                    setSymbol(a.symbol);
                    setAmountText("");
                    setReceipt(null);
                  }}
                  className="sr-only"
                />
                <TokenIcon symbol={a.symbol} className="size-7 shrink-0 text-[9px]" />
                <span className="min-w-0">
                  <span className="block truncate text-[13px] font-medium">{a.symbol}</span>
                  <span className={cn("angka block truncate text-[11px]", stale ? "text-turun" : "text-tinta-lembut")}>
                    {stale ? "price too old" : wallet ? `Have ${formatAmount(wallet[a.symbol] ?? 0n, a.decimals, 2)}` : a.label}
                  </span>
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <div className="mt-3 rounded-[16px] bg-kabut p-4 ring-lumut/50 focus-within:ring-2">
        <div className="flex items-center justify-between text-[13px] text-tinta-lembut">
          <span>You add</span>
          <span className="angka">
            Balance {wallet ? `${formatAmount(balance, asset.decimals, 4)} ${asset.symbol}` : "-"}
            {wallet && (
              <button
                type="button"
                onClick={() => setAmountText(formatAmount(balance, asset.decimals, asset.decimals).replaceAll(",", ""))}
                aria-label={`Add all your ${asset.symbol}`}
                className="ml-2 cursor-pointer font-medium text-lumut hover:underline"
              >
                Max
              </button>
            )}
          </span>
        </div>
        <div className="mt-3 flex items-center gap-3">
          <input
            aria-label={`Amount of ${asset.symbol} to add`}
            inputMode="decimal"
            placeholder="0"
            value={amountText}
            onChange={(e) => {
              setAmountText(e.target.value.replace(",", "."));
              setReceipt(null);
            }}
            className="angka w-full min-w-0 bg-transparent text-[32px] leading-none font-medium outline-none placeholder:text-tinta-lembut/50"
          />
          <span className="inline-flex h-10 shrink-0 items-center gap-2 rounded-full border border-garis bg-permukaan pr-3 pl-1.5 font-medium">
            <TokenIcon symbol={asset.symbol} className="size-7 text-[8px]" />
            {asset.symbol}
          </span>
        </div>
      </div>

      <dl className="mt-4 space-y-2 px-2 text-[13px]">
        <Row term="Value at feed price" value={preview?.ok ? usd2.format(toNumber(preview.valueUsdc, state.usdcDecimals)) : "-"} />
        <Row term="Pool fee (0.3%), stays in pool" value={preview?.ok ? usd2.format(toNumber(preview.feeUsdc, state.usdcDecimals)) : "-"} />
        <Row term="Pool shares you get" value={preview?.ok ? `${formatAmount(preview.shares, SHARE_DECIMALS, 4)} ${SHARE_SYMBOL}` : "-"} />
        {wallet && (
          <Row term="Your share after" value={preview?.ok ? `${shareOfPool(sharesAfter, totalAfter).toFixed(4)}% of the pool` : "-"} />
        )}
      </dl>

      <button
        type="button"
        onClick={add}
        disabled={!(gate.action && !problem) && (Boolean(problem) || busy)}
        className="mt-4 h-[52px] w-full cursor-pointer rounded-[14px] bg-lumut text-[17px] font-semibold text-white transition hover:bg-lumut-tua disabled:cursor-not-allowed disabled:bg-riak disabled:text-tinta-lembut"
      >
        {busy ? "Adding…" : (problem ?? gate.action?.label ?? (shared.mode === "contoh" ? "Add liquidity (demo)" : "Add liquidity"))}
      </button>
    </>
  );
}

function WithdrawPanel({ state, busy, setBusy, setReceipt, log }: PanelProps) {
  const shared = usePool()!;
  const connected = useWallet();
  const { balances: wallet, gate, live } = useLiquidityWallet();
  const owned = wallet?.[SHARE_SYMBOL] ?? 0n;
  const [sharesText, setSharesText] = useState("");
  const shares = parseAmount(sharesText, SHARE_DECIMALS);
  const payouts: Payout[] = shares ? previewRemove(state, shares).filter((p) => p.amount > 0n) : [];

  let problem: string | null = null;
  if (gate.problem || gate.action) problem = gate.problem;
  else if (owned === 0n) problem = "No pool shares yet";
  else if (sharesText !== "" && shares === null) problem = "Enter a valid amount";
  else if (!shares) problem = "Enter an amount";
  else if (shares > owned) problem = "Not enough pool shares";
  else if (payouts.length === 0) problem = "Amount too small";

  function preset(pct: bigint) {
    const amount = pct === 100n ? owned : (owned * pct) / 100n;
    setSharesText(formatAmount(amount, SHARE_DECIMALS, SHARE_DECIMALS).replaceAll(",", ""));
    setReceipt(null);
  }

  async function withdrawLive(shares: bigint) {
    if (!connected) return;
    setBusy(true);
    setReceipt(null);
    try {
      const done = await connected.removeLiquidity(shares);
      const list = done.payouts
        .filter((p) => p.amount > 0n)
        .map((p) => `${formatAmount(p.amount, p.decimals, p.symbol === "USDC" ? 2 : 4)} ${p.symbol}`)
        .join(", ");
      setReceipt({ text: `Withdrawal done. Burned ${formatAmount(shares, SHARE_DECIMALS, 4)} ${SHARE_SYMBOL}, got ${list}.`, explorer: done.explorer, ok: true });
      log(`Withdrew ${formatAmount(shares, SHARE_DECIMALS, 4)} ${SHARE_SYMBOL}`, list);
      setSharesText("");
    } catch (err) {
      setReceipt({ text: err instanceof Error ? err.message : String(err), explorer: null, ok: false });
    } finally {
      setBusy(false);
    }
  }

  function withdraw() {
    if (gate.action) return gate.action.run();
    if (problem || !shares) return;
    if (live) return void withdrawLive(shares);
    setBusy(true);
    setReceipt(null);
    window.setTimeout(() => {
      try {
        const paid = shared.removeLiquidity(shares).filter((p) => p.amount > 0n);
        const list = paid.map((p) => `${formatAmount(p.amount, p.decimals, p.symbol === "USDC" ? 2 : 4)} ${p.symbol}`).join(", ");
        setReceipt({ text: `Simulated withdrawal done. Burned ${formatAmount(shares, SHARE_DECIMALS, 4)} ${SHARE_SYMBOL}, got ${list}.`, explorer: null, ok: true });
        log(`Withdrew ${formatAmount(shares, SHARE_DECIMALS, 4)} ${SHARE_SYMBOL}`, list);
        setSharesText("");
      } catch (err) {
        setReceipt({ text: err instanceof Error ? err.message : String(err), explorer: null, ok: false });
      }
      setBusy(false);
    }, 900);
  }

  return (
    <>
      <div className="rounded-[16px] bg-kabut p-4 ring-lumut/50 focus-within:ring-2">
        <div className="flex items-center justify-between text-[13px] text-tinta-lembut">
          <span>Pool shares to withdraw</span>
          <span className="angka">You have {wallet ? `${formatAmount(owned, SHARE_DECIMALS, 4)} ${SHARE_SYMBOL}` : "-"}</span>
        </div>
        <div className="mt-3 flex items-center gap-3">
          <input
            aria-label={`Amount of ${SHARE_SYMBOL} to withdraw`}
            inputMode="decimal"
            placeholder="0"
            value={sharesText}
            onChange={(e) => {
              setSharesText(e.target.value.replace(",", "."));
              setReceipt(null);
            }}
            className="angka w-full min-w-0 bg-transparent text-[32px] leading-none font-medium outline-none placeholder:text-tinta-lembut/50"
          />
          <span className="inline-flex h-10 shrink-0 items-center rounded-full border border-garis bg-permukaan px-3 font-medium">
            {SHARE_SYMBOL}
          </span>
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5" aria-label="Quick amounts">
          {PRESETS.map((p) => (
            <Pill key={String(p)} onClick={() => preset(p)} disabled={!wallet || owned === 0n} className="h-8 text-[13px] disabled:cursor-not-allowed disabled:opacity-50">
              {p === 100n ? "All" : `${p}%`}
            </Pill>
          ))}
        </div>
      </div>

      <div className="mt-4 px-2">
        <h4 className="text-[13px] text-tinta-lembut">You get back</h4>
        {payouts.length === 0 ? (
          <p className="mt-2 text-[13px] text-tinta-lembut">Your part of every token in the pool, in the same mix as the pool.</p>
        ) : (
          <ul aria-label="You get back" className="mt-2 space-y-1.5 text-[13px]">
            {payouts.map((p) => (
              <li key={p.symbol} className="flex items-center gap-2">
                <TokenIcon symbol={p.symbol} className="size-6 text-[8px]" />
                <span className="flex-1">{p.symbol}</span>
                <span className="angka font-medium">
                  {formatAmount(p.amount, p.decimals, p.symbol === "USDC" ? 2 : p.decimals === STOCK_DECIMALS ? 6 : 4)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <button
        type="button"
        onClick={withdraw}
        disabled={!(gate.action && !problem) && (Boolean(problem) || busy)}
        className="mt-4 h-[52px] w-full cursor-pointer rounded-[14px] bg-lumut text-[17px] font-semibold text-white transition hover:bg-lumut-tua disabled:cursor-not-allowed disabled:bg-riak disabled:text-tinta-lembut"
      >
        {busy ? "Withdrawing…" : (problem ?? gate.action?.label ?? (shared.mode === "contoh" ? "Withdraw (demo)" : "Withdraw"))}
      </button>
    </>
  );
}

function Row({ term, value }: { term: string; value: string }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="shrink-0 text-tinta-lembut">{term}</dt>
      <dd className="angka text-right font-medium">{value}</dd>
    </div>
  );
}
