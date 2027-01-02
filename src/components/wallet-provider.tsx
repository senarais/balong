"use client";

// Feature 7: the user's own wallet, shared by the header button, the swap card and the liquidity
// card. Live mode connects the browser's wallet (MetaMask or any injected wallet) through wagmi:
// the wallet signs every transaction itself, the site never sees a private key. Demo mode keeps the
// sample wallet of feature 6, which can be disconnected and connected again to try the flow.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { getAddress, parseAbi, parseEventLogs, type Address, type Hash } from "viem";
import { WagmiProvider, useConfig, useConnection, useConnectors } from "wagmi";
import {
  connect as wagmiConnect,
  disconnect as wagmiDisconnect,
  getPublicClient,
  simulateContract,
  switchChain as wagmiSwitchChain,
  waitForTransactionReceipt,
  writeContract,
} from "wagmi/actions";
import { ConnectWalletModal } from "@/components/connect-wallet-modal";
import { usePool } from "@/components/pool-provider";
import { SHARE_SYMBOL, type Payout } from "@/lib/liquidity";
import type { LiveSettings } from "@/lib/read-pool";
import { makeWagmiConfig } from "@/lib/wagmi-config";
import { DEMO_ADDRESS, chainFor, deadlineFrom, explainError, explorerTxUrl, needsApproval, withdrawMinimums } from "@/lib/wallet";

export const POOL_WRITE_ABI = parseAbi([
  "function swapUsdcForStock(address token, uint256 usdcIn, uint256 minStockOut, address recipient, uint256 deadline) returns (uint256)",
  "function swapStockForUsdc(address token, uint256 stockIn, uint256 minUsdcOut, address recipient, uint256 deadline) returns (uint256)",
  "function addLiquidity(address token, uint256 amount, uint256 minShares, address recipient, uint256 deadline) returns (uint256)",
  "function removeLiquidity(uint256 shares, uint256[] minAmounts, address recipient, uint256 deadline) returns (uint256[])",
  "function previewRemoveLiquidity(uint256 shares) view returns (address[] tokens, uint256[] amounts)",
  "event Swap(address indexed trader, address indexed recipient, address indexed token, bool usdcToStock, uint256 amountIn, uint256 amountOut, uint256 feeUsdc, uint256 price)",
  "event LiquidityAdded(address indexed provider, address indexed recipient, address indexed token, uint256 amount, uint256 valueUsdc, uint256 feeUsdc, uint256 shares)",
]);
const ERC20_ABI = parseAbi([
  "function balanceOf(address) view returns (uint256)",
  "function allowance(address owner, address spender) view returns (uint256)",
  "function approve(address spender, uint256 amount) returns (bool)",
]);

export type WalletStatus = "disconnected" | "connecting" | "connected";
export type WalletOption = { id: string; name: string; detail: string; available: boolean };
export type TxDone = { hash: Hash; explorer: string | null };

export type LiveSwap = { buying: boolean; token: string; amountIn: bigint; minOut: bigint };

type WalletValue = {
  kind: "demo" | "live";
  status: WalletStatus;
  address: string | null;
  /** The wallet app's name, e.g. "MetaMask", or "Sample wallet" in demo mode. */
  walletName: string | null;
  /** The chain the site works on. */
  chainName: string;
  /** Live: connected, but the wallet is on another chain. */
  wrongChain: boolean;
  /** Token symbol (and "BLP") -> units. Null while not connected or not read yet. */
  balances: Record<string, bigint> | null;
  /** Live: what the wallet is waiting for right now ("Approve USDC in your wallet…"). */
  step: string | null;
  /** The last connect or switch problem, in plain words. */
  error: string | null;
  options: WalletOption[];
  pickerOpen: boolean;
  openPicker: () => void;
  closePicker: () => void;
  connect: (id: string) => Promise<void>;
  disconnect: () => void;
  switchChain: () => Promise<void>;
  /** Live only. Each resolves after the transaction is mined, or throws a plain reason. */
  swap: (args: LiveSwap) => Promise<TxDone & { amountOut: bigint }>;
  /** `symbol` is "USDC" or a stock token symbol in the pool. */
  addLiquidity: (symbol: string, amount: bigint, minShares: bigint) => Promise<TxDone & { shares: bigint }>;
  removeLiquidity: (shares: bigint) => Promise<TxDone & { payouts: Payout[] }>;
};

const WalletContext = createContext<WalletValue | null>(null);

/** For tests: puts a ready-made wallet on the page (the live one needs a browser wallet). */
export const WalletTestContext = WalletContext;

/** The page's wallet, or null outside a WalletProvider (cards then keep the sample wallet). */
export function useWallet(): WalletValue | null {
  return useContext(WalletContext);
}

export function WalletProvider({ live, children }: { live: LiveSettings | null; children: React.ReactNode }) {
  if (!live) return <DemoWallet>{children}</DemoWallet>;
  return <LiveWalletRoot live={live}>{children}</LiveWalletRoot>;
}

function Shell({ value, children }: { value: WalletValue; children: React.ReactNode }) {
  return (
    <WalletContext value={value}>
      {children}
      <ConnectWalletModal />
    </WalletContext>
  );
}

const liveOnly = () => Promise.reject(new Error("Demo mode books this without a wallet transaction."));

function DemoWallet({ children }: { children: React.ReactNode }) {
  const shared = usePool();
  const [status, setStatus] = useState<WalletStatus>("connected");
  const [pickerOpen, setPickerOpen] = useState(false);
  const connect = useCallback(async (id: string) => {
    if (id !== "demo") return;
    setStatus("connecting");
    await new Promise((r) => window.setTimeout(r, 600));
    setStatus("connected");
    setPickerOpen(false);
  }, []);
  const value: WalletValue = {
    kind: "demo",
    status,
    address: status === "connected" ? DEMO_ADDRESS : null,
    walletName: "Sample wallet",
    chainName: "Sepolia",
    wrongChain: false,
    balances: status === "connected" ? (shared?.wallet ?? null) : null,
    step: null,
    error: null,
    options: [
      { id: "demo", name: "Sample wallet", detail: "Demo mode, made-up funds", available: true },
      { id: "injected", name: "MetaMask or browser wallet", detail: "Live mode only", available: false },
    ],
    pickerOpen,
    openPicker: () => setPickerOpen(true),
    closePicker: () => setPickerOpen(false),
    connect,
    disconnect: () => setStatus("disconnected"),
    switchChain: async () => {},
    swap: liveOnly,
    addLiquidity: liveOnly,
    removeLiquidity: liveOnly,
  };
  return <Shell value={value}>{children}</Shell>;
}

function LiveWalletRoot({ live, children }: { live: LiveSettings; children: React.ReactNode }) {
  const [config] = useState(() => makeWagmiConfig(live));
  const [queryClient] = useState(() => new QueryClient());
  return (
    <WagmiProvider config={config}>
      <QueryClientProvider client={queryClient}>
        <LiveWallet live={live}>{children}</LiveWallet>
      </QueryClientProvider>
    </WagmiProvider>
  );
}

const noSubscribe = () => () => {};

function LiveWallet({ live, children }: { live: LiveSettings; children: React.ReactNode }) {
  const config = useConfig();
  const connection = useConnection();
  const connectors = useConnectors();
  const shared = usePool();
  const chain = useMemo(() => chainFor(live.chainId, live.rpcUrl), [live]);
  const pool = getAddress(live.pool);
  const usdc = getAddress(live.usdc);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [step, setStep] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [balances, setBalances] = useState<Record<string, bigint> | null>(null);
  const [readCount, setReadCount] = useState(0);
  // Whether the browser has a wallet at all (read after hydration, so the server and browser agree).
  const hasInjected = useSyncExternalStore(
    noSubscribe,
    () => typeof (window as { ethereum?: unknown }).ethereum !== "undefined",
    () => true,
  );

  const address = connection.status === "connected" ? connection.address : null;
  const status: WalletStatus =
    connection.status === "connected" ? "connected" : connection.status === "disconnected" ? "disconnected" : "connecting";
  const wrongChain = status === "connected" && connection.chainId !== chain.id;
  const state = shared?.pool.status === "ready" ? shared.pool.state : null;
  const tokenKey = state ? state.tokens.map((t) => `${t.symbol}:${t.address}`).join(",") : "";
  const refreshedAt = shared?.refreshedAt ?? null;

  // The wallet's balances: USDC, every token in the pool and pool shares. Read again after each
  // pool read and after each transaction.
  useEffect(() => {
    if (!address || !state || wrongChain) return;
    let cancelled = false;
    const client = getPublicClient(config, { chainId: chain.id });
    if (!client) return;
    const entries: [string, Address][] = [
      ["USDC", usdc],
      [SHARE_SYMBOL, pool],
      ...state.tokens.map((t) => [t.symbol, getAddress(t.address)] as [string, Address]),
    ];
    Promise.all(
      entries.map(([, token]) => client.readContract({ address: token, abi: ERC20_ABI, functionName: "balanceOf", args: [address] })),
    ).then(
      (values) => {
        if (!cancelled) setBalances(Object.fromEntries(entries.map(([symbol], i) => [symbol, values[i]])));
      },
      () => {
        if (!cancelled) setBalances(null);
      },
    );
    return () => void (cancelled = true);
    // tokenKey stands for state.tokens; refreshedAt and readCount ask for a new read.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [address, tokenKey, refreshedAt, readCount, wrongChain, config, chain.id, pool, usdc]);

  const injected = connectors[0];
  const options: WalletOption[] = [
    {
      id: "injected",
      name: injected && injected.name !== "Injected" ? injected.name : "MetaMask or browser wallet",
      detail: hasInjected ? `Connects on ${chain.name}` : "No wallet found in this browser",
      available: hasInjected && Boolean(injected),
    },
  ];

  const connect = useCallback(
    async (id: string) => {
      const connector = connectors.find((c) => c.id === id) ?? connectors[0];
      if (!connector) return;
      setError(null);
      try {
        await wagmiConnect(config, { connector, chainId: chain.id });
        setPickerOpen(false);
      } catch (err) {
        setError(explainError(err));
      }
    },
    [config, connectors, chain.id],
  );

  const switchChain = useCallback(async () => {
    setError(null);
    try {
      await wagmiSwitchChain(config, { chainId: chain.id });
    } catch (err) {
      setError(explainError(err));
    }
  }, [config, chain.id]);

  /** Simulates (to get the pool's own refusal reason first), sends, and waits for the receipt. */
  const send = useCallback(
    async (label: string, request: Parameters<typeof simulateContract>[1]) => {
      if (!address) throw new Error("Connect a wallet first.");
      setStep(label);
      try {
        const sim = await simulateContract(config, { ...request, account: address, chainId: chain.id } as never);
        const hash = await writeContract(config, sim.request as never);
        setStep("Waiting for the network…");
        const receipt = await waitForTransactionReceipt(config, { hash, chainId: chain.id });
        if (receipt.status !== "success") throw new Error("The transaction failed on the network.");
        return { hash, receipt, result: sim.result as unknown };
      } finally {
        setStep(null);
      }
    },
    [address, config, chain.id],
  );

  /** Lets the pool take `amount` of `token`, asking the wallet only when the allowance is short. */
  const allow = useCallback(
    async (token: Address, symbol: string, amount: bigint) => {
      if (!address) throw new Error("Connect a wallet first.");
      const client = getPublicClient(config, { chainId: chain.id })!;
      const allowance = await client.readContract({ address: token, abi: ERC20_ABI, functionName: "allowance", args: [address, pool] });
      if (!needsApproval(allowance, amount)) return;
      await send(`Allow the pool to take ${symbol} in your wallet…`, {
        address: token,
        abi: ERC20_ABI,
        functionName: "approve",
        args: [pool, amount],
      });
    },
    [address, config, chain.id, pool, send],
  );

  const afterTx = useCallback(() => {
    shared?.reload();
    setReadCount((n) => n + 1);
  }, [shared]);

  const now = () => Math.floor(Date.now() / 1000);
  const done = (hash: Hash): TxDone => ({ hash, explorer: explorerTxUrl(chain.id, hash) });

  const swap = useCallback(
    async ({ buying, token, amountIn, minOut }: LiveSwap) => {
      try {
        const tokenAddress = getAddress(token);
        await allow(buying ? usdc : tokenAddress, buying ? "USDC" : "the stock token", amountIn);
        const { hash, receipt } = await send("Confirm the swap in your wallet…", {
          address: pool,
          abi: POOL_WRITE_ABI,
          functionName: buying ? "swapUsdcForStock" : "swapStockForUsdc",
          args: [tokenAddress, amountIn, minOut, address!, deadlineFrom(now())],
        });
        const event = parseEventLogs({ abi: POOL_WRITE_ABI, eventName: "Swap", logs: receipt.logs })[0];
        afterTx();
        return { ...done(hash), amountOut: event?.args.amountOut ?? 0n };
      } catch (err) {
        throw new Error(explainError(err));
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [allow, send, pool, usdc, address, afterTx, chain.id],
  );

  const addLiquidity = useCallback(
    async (symbol: string, amount: bigint, minShares: bigint) => {
      try {
        const listed = state?.tokens.find((t) => t.symbol === symbol);
        if (symbol !== "USDC" && !listed) throw new Error(`${symbol} isn't in the pool.`);
        const tokenAddress = symbol === "USDC" ? usdc : getAddress(listed!.address);
        await allow(tokenAddress, symbol, amount);
        const { hash, receipt } = await send("Confirm the deposit in your wallet…", {
          address: pool,
          abi: POOL_WRITE_ABI,
          functionName: "addLiquidity",
          args: [tokenAddress, amount, minShares, address!, deadlineFrom(now())],
        });
        const event = parseEventLogs({ abi: POOL_WRITE_ABI, eventName: "LiquidityAdded", logs: receipt.logs })[0];
        afterTx();
        return { ...done(hash), shares: event?.args.shares ?? 0n };
      } catch (err) {
        throw new Error(explainError(err));
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [allow, send, pool, usdc, address, afterTx, chain.id, state],
  );

  const removeLiquidity = useCallback(
    async (shares: bigint) => {
      try {
        const client = getPublicClient(config, { chainId: chain.id })!;
        const [tokens, preview] = await client.readContract({
          address: pool,
          abi: POOL_WRITE_ABI,
          functionName: "previewRemoveLiquidity",
          args: [shares],
        });
        const { hash, result } = await send("Confirm the withdrawal in your wallet…", {
          address: pool,
          abi: POOL_WRITE_ABI,
          functionName: "removeLiquidity",
          args: [shares, withdrawMinimums(preview), address!, deadlineFrom(now())],
        });
        const amounts = (result as readonly bigint[]) ?? [];
        const bySymbol = (a: string) =>
          a.toLowerCase() === usdc.toLowerCase()
            ? { symbol: "USDC", decimals: state?.usdcDecimals ?? 6 }
            : (() => {
                const t = state?.tokens.find((x) => x.address.toLowerCase() === a.toLowerCase());
                return { symbol: t?.symbol ?? a, decimals: t?.tokenDecimals ?? 18 };
              })();
        afterTx();
        return { ...done(hash), payouts: tokens.map((a, i) => ({ ...bySymbol(a), amount: amounts[i] ?? 0n })) };
      } catch (err) {
        throw new Error(explainError(err));
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [config, chain.id, pool, usdc, send, address, afterTx, state],
  );

  const value: WalletValue = {
    kind: "live",
    status,
    address,
    walletName: connection.connector?.name ?? null,
    chainName: chain.name,
    wrongChain,
    balances: address && !wrongChain ? balances : null,
    step,
    error,
    options,
    pickerOpen,
    openPicker: () => {
      setError(null);
      setPickerOpen(true);
    },
    closePicker: () => setPickerOpen(false),
    connect,
    disconnect: () => {
      void wagmiDisconnect(config);
      setBalances(null);
    },
    switchChain,
    swap,
    addLiquidity,
    removeLiquidity,
  };
  return <Shell value={value}>{children}</Shell>;
}
