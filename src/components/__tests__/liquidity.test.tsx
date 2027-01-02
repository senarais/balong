import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { LiquiditySection } from "@/components/liquidity-section";
import { PoolProvider } from "@/components/pool-provider";
import { PoolSection } from "@/components/pool-section";
import { SwapCard } from "@/components/swap-card";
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

const run = async (ms = 1000) => {
  await act(async () => {
    vi.advanceTimersByTime(ms);
  });
};

describe("add and withdraw liquidity (demo mode)", () => {
  it("adds USDC, books it into the pool card and gives pool shares", async () => {
    vi.useFakeTimers();
    render(
      <PoolProvider mode="contoh" stocks={DEMO_STOCKS} live={null}>
        <PoolSection symbols={symbols} />
        <LiquiditySection />
      </PoolProvider>,
    );
    expect(screen.getByText("$651,589")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Enter an amount" })).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Amount of USDC to add"), { target: { value: "1000" } });
    expect(screen.getByText("$3.00")).toBeTruthy(); // fee
    expect(screen.getByText("997 BLP")).toBeTruthy(); // $1 shares, minus 0.3%
    fireEvent.click(screen.getByRole("button", { name: "Add liquidity (demo)" }));
    await run();
    expect(screen.getByRole("status").textContent).toContain("Added 1,000 USDC, got 997 BLP");
    expect(screen.getByText("$652,589")).toBeTruthy();
    expect(screen.getByText("997 BLP")).toBeTruthy(); // your shares
    expect(screen.getByText("Balance 9,000 USDC")).toBeTruthy();
    const list = screen.getByRole("list", { name: "Your liquidity activity" });
    expect(within(list).getByText("Added 1,000 USDC")).toBeTruthy();
  });

  it("shares one sample wallet with the swap card, so a bought stock can be added", async () => {
    vi.useFakeTimers();
    render(
      <PoolProvider mode="contoh" stocks={DEMO_STOCKS} live={null}>
        <SwapCard stocks={DEMO_STOCKS} mode="contoh" />
        <LiquiditySection />
      </PoolProvider>,
    );
    fireEvent.change(screen.getByLabelText("Amount of USDC to pay"), { target: { value: "1000" } });
    fireEvent.click(screen.getByRole("button", { name: "Swap (demo)" }));
    await run(1300);
    const picker = screen.getByRole("radiogroup", { name: "Token to add" });
    expect(within(picker).getByText("Have 9,000")).toBeTruthy(); // USDC left
    expect(within(picker).getByText("Have 5.46")).toBeTruthy(); // NVDAon bought
    fireEvent.click(within(picker).getByLabelText("NVDAon, Ondo"));
    fireEvent.click(screen.getByRole("button", { name: "Add all your NVDAon" }));
    fireEvent.click(screen.getByRole("button", { name: "Add liquidity (demo)" }));
    await run();
    expect(screen.getByText(/Simulated deposit done\. Added 5\.466 NVDAon/)).toBeTruthy();
    expect(within(picker).getByLabelText("NVDAon, Ondo").closest("label")?.textContent).toContain("Have 0");
  });

  it("withdraws your part of every token, even when a price is too old", async () => {
    vi.useFakeTimers();
    const state = demoPool(DEMO_STOCKS);
    render(
      <PoolProvider mode="contoh" stocks={DEMO_STOCKS} live={null} demoState={state}>
        <LiquiditySection />
      </PoolProvider>,
    );
    fireEvent.change(screen.getByLabelText("Amount of USDC to add"), { target: { value: "10000" } });
    fireEvent.click(screen.getByRole("button", { name: "Add liquidity (demo)" }));
    await run();

    fireEvent.click(screen.getByRole("tab", { name: "Withdraw" }));
    expect(screen.getByRole("tab", { name: "Withdraw" }).getAttribute("aria-selected")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "All" }));
    const back = screen.getByRole("list", { name: "You get back" });
    expect(within(back).getAllByRole("listitem").length).toBe(7); // USDC and all six stock tokens
    fireEvent.click(screen.getByRole("button", { name: "Withdraw (demo)" }));
    await run();
    expect(screen.getByRole("status").textContent).toContain("Simulated withdrawal done. Burned 9,970 BLP");
    expect(screen.getByRole("button", { name: "No pool shares yet" })).toBeTruthy();
  });

  it("pauses adding while a stock in the pool has a price that is too old", () => {
    const state = demoPool(DEMO_STOCKS);
    state.tokens[2] = { ...state.tokens[2], priceOk: false, price: 0n };
    render(
      <PoolProvider mode="contoh" stocks={DEMO_STOCKS} live={null} demoState={state}>
        <LiquiditySection />
      </PoolProvider>,
    );
    fireEvent.change(screen.getByLabelText("Amount of USDC to add"), { target: { value: "100" } });
    expect(screen.getByRole("button", { name: "TSLA price too old, adding paused" })).toBeTruthy();
    expect(screen.getByText("price too old")).toBeTruthy();
  });

  it("shows the live pool's shares and waits for a wallet in live mode", async () => {
    const state = demoPool(DEMO_STOCKS);
    readPool.mockResolvedValueOnce(state);
    const live = { rpcUrl: "http://rpc.invalid", chainId: 31337, pool: "0x0", usdc: "0x0" };
    render(
      <PoolProvider mode="asli" stocks={DEMO_STOCKS} live={live}>
        <LiquiditySection />
      </PoolProvider>,
    );
    expect(await screen.findByText("651,589")).toBeTruthy(); // shares that exist
    expect(screen.getByText("$1.000000")).toBeTruthy();
    expect(screen.getByText("Needs a wallet")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Amount of USDC to add"), { target: { value: "100" } });
    expect((screen.getByRole("button", { name: "Connect a wallet" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole("tab", { name: "Withdraw" }));
    expect((screen.getByRole("button", { name: "Connect a wallet" }) as HTMLButtonElement).disabled).toBe(true);
  });
});
