import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MotionGlobalConfig } from "motion/react";
import { hasReducedMotionListener, prefersReducedMotion } from "motion-dom";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { HistoryView } from "@/components/history-view";
import { PoolProvider, usePool } from "@/components/pool-provider";
import { WalletProvider, WalletTestContext, useWallet } from "@/components/wallet-provider";
import { DEMO_STOCKS } from "@/lib/demo-data";
import { recordToRow, type HistoryRecord } from "@/lib/history";
import { demoPool } from "@/lib/pool";

const readPool = vi.fn();
const readChainHistory = vi.fn();
vi.mock("@/lib/read-pool", () => ({ readPool: (...args: unknown[]) => readPool(...args) }));
vi.mock("@/lib/read-history", () => ({ readChainHistory: (...args: unknown[]) => readChainHistory(...args) }));
vi.mock("next/navigation", () => ({ usePathname: () => "/history" }));

beforeAll(() => {
  MotionGlobalConfig.skipAnimations = true;
  class Observer {
    observe() {}
    unobserve() {}
    disconnect() {}
    takeRecords() {
      return [];
    }
  }
  vi.stubGlobal("ResizeObserver", Observer);
  vi.stubGlobal("IntersectionObserver", Observer);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  readPool.mockReset();
  readChainHistory.mockReset();
  class Observer {
    observe() {}
    unobserve() {}
    disconnect() {}
    takeRecords() {
      return [];
    }
  }
  vi.stubGlobal("ResizeObserver", Observer);
  vi.stubGlobal("IntersectionObserver", Observer);
});

/** Buttons that do what the swap and liquidity cards do in demo mode. */
function Actions() {
  const pool = usePool()!;
  const wallet = useWallet()!;
  return (
    <>
      <button onClick={() => pool.recordSwap({ buying: true, symbol: "NVDAx", amountIn: 100_000_000n, amountOut: 546_600_000_000_000_000n, feeUsdc: 300_000n })}>
        test buy
      </button>
      <button onClick={() => pool.addLiquidity("USDC", 50_000_000n)}>test add</button>
      <button onClick={() => wallet.disconnect()}>test disconnect</button>
    </>
  );
}

function DemoPage() {
  return (
    <PoolProvider mode="contoh" stocks={DEMO_STOCKS} live={null}>
      <WalletProvider live={null}>
        <Actions />
        <HistoryView stocks={DEMO_STOCKS} mode="contoh" live={null} supabase={null} />
      </WalletProvider>
    </PoolProvider>
  );
}

const transactions = () => screen.getByRole("region", { name: "Transactions" });

describe("history page, demo mode", () => {
  it("lists the sample wallet's trades by day with a summary", () => {
    render(<DemoPage />);
    expect(screen.getByRole("heading", { name: "Your history" })).toBeTruthy();
    expect(screen.getByText(/older trades are made up/)).toBeTruthy();
    const list = transactions();
    expect(within(list).getByRole("heading", { name: /Today/ })).toBeTruthy();
    expect(within(list).getByRole("heading", { name: /Yesterday/ })).toBeTruthy();
    expect(within(list).getByText("Bought 2.3126 TSLAx")).toBeTruthy();
    expect(within(list).getByText("Sold 1.5 AAPLx")).toBeTruthy();
    expect(within(list).getByText("Added 2,000 USDC to the pool")).toBeTruthy();
    expect(within(list).getAllByText("Sample")).toHaveLength(5);
    const summary = screen.getByRole("region", { name: "Summary" });
    expect(within(summary).getByText("4")).toBeTruthy(); // swaps
    expect(within(summary).getByText("2,123.05")).toBeTruthy(); // swapped, USDC
  });

  it("filters by kind", () => {
    render(<DemoPage />);
    const show = screen.getByRole("group", { name: "Show" });
    fireEvent.click(within(show).getByRole("button", { name: /Sells/ }));
    expect(within(show).getByRole("button", { name: /Sells/ }).getAttribute("aria-pressed")).toBe("true");
    expect(within(transactions()).getAllByRole("listitem")).toHaveLength(1);
    fireEvent.click(within(show).getByRole("button", { name: /Pool moves/ }));
    expect(within(transactions()).getByText("Added 2,000 USDC to the pool")).toBeTruthy();
    expect(within(transactions()).queryByText(/Bought/)).toBeNull();
  });

  it("shows details with the time in two zones", () => {
    render(<DemoPage />);
    const row = within(transactions()).getByText("Sold 1.5 AAPLx").closest("details")!;
    fireEvent.click(within(row).getByText("Sold 1.5 AAPLx"));
    const when = within(row).getByLabelText("When");
    expect(within(when).getByText("Your time")).toBeTruthy();
    expect(within(when).getByText("UTC")).toBeTruthy();
    expect(within(row).getByText(/demo mode books it without a chain/)).toBeTruthy();
  });

  it("adds swaps and deposits tried this visit on top", () => {
    render(<DemoPage />);
    fireEvent.click(screen.getByText("test buy"));
    fireEvent.click(screen.getByText("test add"));
    const list = transactions();
    expect(within(list).getAllByText("This visit")).toHaveLength(2);
    expect(within(list).getByText("Bought 0.5466 NVDAx")).toBeTruthy();
    expect(within(list).getByText("Added 50 USDC to the pool")).toBeTruthy();
    // The newest is first.
    expect(within(list).getAllByRole("listitem")[0].textContent).toContain("Added 50 USDC");
    expect(within(screen.getByRole("group", { name: "Show" })).getByRole("button", { name: /All/ }).textContent).toContain("7");
  });

  it("asks to connect when the wallet is disconnected", async () => {
    vi.useFakeTimers();
    render(<DemoPage />);
    fireEvent.click(screen.getByText("test disconnect"));
    const panel = screen.getByRole("region", { name: "Connect a wallet" });
    fireEvent.click(within(panel).getByRole("button", { name: "Connect wallet" }));
    // The wallet picker opens; picking the sample wallet brings the list back.
    fireEvent.click(screen.getByRole("button", { name: /Sample wallet/ }));
    await act(async () => {
      vi.advanceTimersByTime(700);
    });
    expect(screen.getByRole("region", { name: "Transactions" })).toBeTruthy();
  });
});

// Live mode: the wallet is faked (the real one needs a browser wallet); pool and chain reads are mocked.
const ME = "0xf39fd6e51aad88f6f4ce6ab8827279cfffb92266";
const POOL = "0x610178dA211FEF7D417bC0e6FeD39F05609AD788";
const USDC = "0x8A791620dd6260079BF849Dc5567aDC3F2FdC318";
const live = { rpcUrl: "http://127.0.0.1:8545", chainId: 11155111, pool: POOL, usdc: USDC };

describe("history page, live mode", () => {
  const state = demoPool(DEMO_STOCKS);
  const nvdax = state.tokens.find((t) => t.symbol === "NVDAx")!;
  const record: HistoryRecord = {
    chainId: 11155111,
    pool: POOL.toLowerCase(),
    txHash: `0x${"ab".repeat(32)}`,
    logIndex: 0,
    block: 9_000_123,
    time: Math.floor(Date.now() / 1000) - 120,
    kind: "buy",
    account: ME,
    recipient: ME,
    token: nvdax.address.toLowerCase(),
    amountIn: 200_000_000n,
    amountOut: 1_093_200_000_000_000_000n,
    feeUsdc: 600_000n,
    price: 18_240_000_000n,
    shares: 0n,
    valueUsdc: 200_000_000n,
    payouts: [],
  };

  function LivePage({ supabase }: { supabase: { url: string; anonKey: string; chainId: number } | null }) {
    return (
      <PoolProvider mode="asli" stocks={DEMO_STOCKS} live={live}>
        <FakeLiveWallet>
          <HistoryView stocks={DEMO_STOCKS} mode="asli" live={live} supabase={supabase} fromBlock={9_000_000} />
        </FakeLiveWallet>
      </PoolProvider>
    );
  }

  it("reads the chain when Supabase isn't set up, with an Etherscan link", async () => {
    readPool.mockResolvedValue(state);
    readChainHistory.mockResolvedValue({ records: [record], fromBlock: 9_000_000, toBlock: 9_000_200, latest: 9_000_200 });
    render(<LivePage supabase={null} />);
    expect(await screen.findByText("Bought 1.0932 NVDAx")).toBeTruthy();
    expect(readChainHistory).toHaveBeenCalledWith(live, { account: ME, fromBlock: 9_000_000 });
    expect(screen.getByText("Confirmed")).toBeTruthy();
    expect(screen.getByText("From the chain")).toBeTruthy();
    expect(screen.getByText(/Read straight from the chain, from block 9,000,000/)).toBeTruthy();
    const link = screen.getByRole("link", { name: /on Etherscan/ });
    expect(link.getAttribute("href")).toBe(`https://sepolia.etherscan.io/tx/${record.txHash}`);
  });

  it("syncs, then reads the saved rows from Supabase", async () => {
    readPool.mockResolvedValue(state);
    const fetchMock = vi.fn(async (url: string) => {
      if (url === "/api/history/sync") {
        return new Response(JSON.stringify({ status: "synced", fromBlock: 1, toBlock: 9, latest: 9, rows: 1, caughtUp: true }));
      }
      return new Response(JSON.stringify([recordToRow(record)]));
    });
    vi.stubGlobal("fetch", fetchMock);
    render(<LivePage supabase={{ url: "https://x.supabase.co", anonKey: "anon", chainId: 11155111 }} />);
    expect(await screen.findByText("Bought 1.0932 NVDAx")).toBeTruthy();
    expect(screen.getByText("Saved history")).toBeTruthy();
    expect(readChainHistory).not.toHaveBeenCalled();
    expect(fetchMock.mock.calls[1][0]).toContain("/rest/v1/transactions?");
  });

  it("falls back to the chain when saving fails, and says so", async () => {
    readPool.mockResolvedValue(state);
    readChainHistory.mockResolvedValue({ records: [], fromBlock: 0, toBlock: 1, latest: 1 });
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ status: "error", message: "HTTP 401" }), { status: 502 })));
    render(<LivePage supabase={{ url: "https://x.supabase.co", anonKey: "anon", chainId: 11155111 }} />);
    expect(await screen.findByText(/Saving the history to Supabase failed \(HTTP 401\)/)).toBeTruthy();
    expect(screen.getByRole("heading", { name: "No swaps or pool moves yet" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Make a swap" }).getAttribute("href")).toBe("/swap");
  });

  it("shows a read error with a retry", async () => {
    readPool.mockResolvedValue(state);
    readChainHistory.mockRejectedValueOnce(new Error("The RPC is on chain 1, but the settings say chain 11155111."));
    readChainHistory.mockResolvedValueOnce({ records: [record], fromBlock: 0, toBlock: 1, latest: 1 });
    render(<LivePage supabase={null} />);
    const panel = await screen.findByRole("region", { name: "History could not be read" });
    expect(within(panel).getByText(/settings say chain 11155111/)).toBeTruthy();
    fireEvent.click(within(panel).getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Bought 1.0932 NVDAx")).toBeTruthy();
  });
});

// A connected live wallet without wagmi: the history page only reads its address and chain.
function FakeLiveWallet({ children }: { children: React.ReactNode }) {
  const noop = async () => {};
  return (
    <WalletTestContext
      value={{
        kind: "live",
        status: "connected",
        address: ME,
        walletName: "MetaMask",
        chainName: "Sepolia",
        wrongChain: false,
        balances: null,
        step: null,
        error: null,
        options: [],
        pickerOpen: false,
        openPicker: () => {},
        closePicker: () => {},
        connect: noop,
        disconnect: () => {},
        switchChain: noop,
        swap: () => Promise.reject(new Error("no")),
        addLiquidity: () => Promise.reject(new Error("no")),
        removeLiquidity: () => Promise.reject(new Error("no")),
      }}
    >
      {children}
    </WalletTestContext>
  );
}

describe("summary numbers", () => {
  it("show the exact totals at once when the user asks for less motion", () => {
    // motion reads the media query once and keeps it here; set it as a reduced-motion browser would.
    hasReducedMotionListener.current = true;
    prefersReducedMotion.current = true;
    MotionGlobalConfig.skipAnimations = false;
    try {
      render(<DemoPage />);
      const summary = screen.getByRole("region", { name: "Summary" });
      const shown = [...summary.querySelectorAll('[aria-hidden="true"]')].map((el) => el.textContent);
      expect(shown).toContain("2,123.05");
      expect(shown).toContain("12.37");
    } finally {
      MotionGlobalConfig.skipAnimations = true;
      prefersReducedMotion.current = false;
    }
  });
});
