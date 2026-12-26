import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { PoolProvider } from "@/components/pool-provider";
import { PoolSection } from "@/components/pool-section";
import { SwapCard } from "@/components/swap-card";
import { NumberTicker } from "@/components/ui/number-ticker";
import { DEMO_STOCKS } from "@/lib/demo-data";
import { demoPool } from "@/lib/pool";

const readPool = vi.fn();
vi.mock("@/lib/read-pool", () => ({ readPool: (...args: unknown[]) => readPool(...args) }));

const symbols = DEMO_STOCKS.flatMap((s) => s.tokens.map((t) => t.symbol));

beforeAll(() => {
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
  readPool.mockReset();
});

describe("one shared pool on the page", () => {
  it("books a demo swap into the pool card", async () => {
    vi.useFakeTimers();
    render(
      <PoolProvider mode="contoh" stocks={DEMO_STOCKS} live={null}>
        <SwapCard stocks={DEMO_STOCKS} mode="contoh" />
        <PoolSection symbols={symbols} />
      </PoolProvider>,
    );
    expect(screen.getByText("Sample reserves")).toBeTruthy();
    expect(screen.getByText("$250,000")).toBeTruthy();
    const rows = screen.getByRole("list", { name: "Stock tokens in the pool" });
    expect(within(rows).getByText("420 in pool")).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Amount of USDC to pay"), { target: { value: "1000" } });
    fireEvent.click(screen.getByRole("button", { name: "Swap (demo)" }));
    await act(async () => {
      vi.advanceTimersByTime(1300);
    });
    expect(screen.getByText("$251,000")).toBeTruthy();
    expect(within(rows).getByText("414.53 in pool")).toBeTruthy(); // 420 - 5.466008
    expect(screen.getByText("3 USDC")).toBeTruthy(); // fee earned
  });

  it("refuses a swap the pool cannot pay", () => {
    const small = demoPool(DEMO_STOCKS);
    small.tokens[0] = { ...small.tokens[0], reserve: 2n * 10n ** 18n }; // only 2 NVDAon left
    render(
      <PoolProvider mode="contoh" stocks={DEMO_STOCKS} live={null} demoState={small}>
        <SwapCard stocks={DEMO_STOCKS} mode="contoh" />
      </PoolProvider>,
    );
    fireEvent.change(screen.getByLabelText("Amount of USDC to pay"), { target: { value: "1000" } });
    expect(screen.getByRole("button", { name: "Not enough NVDAon in the pool" })).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Amount of USDC to pay"), { target: { value: "300" } });
    expect(screen.getByRole("button", { name: "Swap (demo)" })).toBeTruthy();
  });

  it("shows live numbers from the contract, and an error instead of made-up numbers", async () => {
    readPool.mockRejectedValueOnce(new Error("The RPC is on chain 1, but the settings say chain 11155111."));
    const live = { rpcUrl: "http://rpc.invalid", chainId: 11155111, pool: "0x0", usdc: "0x0" };
    render(
      <PoolProvider mode="asli" stocks={DEMO_STOCKS} live={live}>
        <PoolSection symbols={symbols} />
      </PoolProvider>,
    );
    expect(screen.getByText("Reading the pool from the contract…")).toBeTruthy();
    expect(await screen.findByText("Couldn't read the pool.")).toBeTruthy();
    expect(screen.getByText(/settings say chain 11155111/)).toBeTruthy();
    expect(screen.queryByText("$250,000")).toBeNull();

    readPool.mockResolvedValueOnce({
      usdcReserve: 5_000_000_000n,
      feesUsdc: 0n,
      usdcDecimals: 6,
      tokens: [
        {
          symbol: "NVDAon", ticker: "NVDA", issuer: "Ondo", reserve: 10n ** 19n, price: 18_240_000_000n,
          priceOk: true, listed: true, tokenDecimals: 18, feedDecimals: 8,
        },
      ],
    });
    fireEvent.click(screen.getByRole("button", { name: /Try again/ }));
    expect(await screen.findByText("$6,824")).toBeTruthy(); // 5,000 + 10 x 182.40
    expect(screen.getByText("From the contract")).toBeTruthy();
  });
});

describe("NumberTicker", () => {
  it("gives screen readers the final value, not the 0 it counts up from", () => {
    render(<NumberTicker value={3} />);
    expect(screen.getByText("3").className).toContain("sr-only");
    expect(screen.getByText("0").getAttribute("aria-hidden")).toBe("true");
  });
});
