import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { PoolProvider } from "@/components/pool-provider";
import { PriceBoard } from "@/components/price-board";
import { PriceRibbon } from "@/components/price-ribbon";
import { SwapCard } from "@/components/swap-card";
import { DEMO_STOCKS } from "@/lib/demo-data";
import { demoPool } from "@/lib/pool";
import { priceToFeed } from "@/lib/quote";

const readPool = vi.fn();
vi.mock("@/lib/read-pool", () => ({ readPool: (...args: unknown[]) => readPool(...args) }));

const LIVE = { chainId: 11155111, rpcUrl: "http://rpc.test", pool: "0x0000000000000000000000000000000000000001", usdc: "0x0000000000000000000000000000000000000002" } as const;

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

async function settle() {
  await act(async () => {
    vi.advanceTimersByTime(1100); // the shared clock ticks every second
  });
}

describe("latest prices, demo mode", () => {
  it("shows each stock's sample feed with its age limit and the tokens using it", async () => {
    vi.useFakeTimers();
    render(
      <PoolProvider mode="contoh" stocks={DEMO_STOCKS} live={null}>
        <PriceBoard stocks={DEMO_STOCKS} />
      </PoolProvider>,
    );
    await settle();
    const list = screen.getByRole("list", { name: "Latest price of each stock" });
    const cards = within(list).getAllByRole("listitem");
    expect(cards).toHaveLength(3);
    const nvda = cards[0];
    expect(within(nvda).getByText("NVDA / USD (sample)")).toBeTruthy();
    expect(within(nvda).getByText("Fresh")).toBeTruthy();
    expect(within(nvda).getByText("NVDAon, NVDAx")).toBeTruthy();
    expect(within(nvda).getByText("1 h")).toBeTruthy();
    expect(within(nvda).getByText("#24")).toBeTruthy();
    expect(within(nvda).getByRole("meter", { name: "Age of the NVDA price" })).toBeTruthy();
    expect(screen.getByText("Updates paused")).toBeTruthy(); // no tick set in this test
  });

  it("moves to a new round on the button, for every token of that stock", async () => {
    vi.useFakeTimers();
    render(
      <PoolProvider mode="contoh" stocks={DEMO_STOCKS} live={null}>
        <PriceBoard stocks={DEMO_STOCKS} />
      </PoolProvider>,
    );
    await settle();
    fireEvent.click(screen.getByRole("button", { name: "New price now" }));
    await settle();
    const cards = within(screen.getByRole("list", { name: "Latest price of each stock" })).getAllByRole("listitem");
    expect(within(cards[0]).getByText("#25")).toBeTruthy();
    expect(within(cards[2]).getByText("#25")).toBeTruthy();
  });

  it("adds a round by itself when it ticks, and stops when paused", async () => {
    vi.useFakeTimers();
    render(
      <PoolProvider mode="contoh" stocks={DEMO_STOCKS} live={null} demoTickMs={10_000}>
        <PriceBoard stocks={DEMO_STOCKS} />
      </PoolProvider>,
    );
    expect(screen.getByText("New sample round every 10s")).toBeTruthy();
    await act(async () => {
      vi.advanceTimersByTime(10_100);
    });
    const first = () => within(screen.getByRole("list", { name: "Latest price of each stock" })).getAllByRole("listitem")[0];
    expect(within(first()).getByText("#25")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Pause updates" }));
    await act(async () => {
      vi.advanceTimersByTime(30_000);
    });
    expect(within(first()).getByText("#25")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Resume updates" }).getAttribute("aria-pressed")).toBe("true");
  });

  it("an old price pauses the swap until a new round comes", async () => {
    vi.useFakeTimers();
    render(
      <PoolProvider mode="contoh" stocks={DEMO_STOCKS} live={null}>
        <SwapCard stocks={DEMO_STOCKS} mode="contoh" />
        <PriceBoard stocks={DEMO_STOCKS} />
      </PoolProvider>,
    );
    await settle();
    expect(screen.getByText("NVDA / USD (sample) · just now")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Amount of USDC to pay"), { target: { value: "1000" } });
    expect(screen.getByText("5.466008", { selector: "output" })).toBeTruthy();

    const nvda = within(screen.getByRole("list", { name: "Latest price of each stock" })).getAllByRole("listitem")[0];
    fireEvent.click(within(nvda).getByRole("button", { name: "Try an old price" }));
    await settle();
    expect(within(nvda).getByText("Too old")).toBeTruthy();
    expect(within(nvda).getByRole("alert").textContent).toContain("swaps of NVDAon and NVDAx are paused");
    expect(screen.getByText("NVDA price too old, swaps paused")).toBeTruthy();
    expect(screen.getByText("No usable price")).toBeTruthy();
    expect((screen.getByRole("button", { name: "NVDA price too old, swaps paused" }) as HTMLButtonElement).disabled).toBe(true);

    fireEvent.click(screen.getByRole("button", { name: "New price now" }));
    await settle();
    expect(within(nvda).getByText("Fresh")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Swap (demo)" })).toBeTruthy();
  });

  it("the price strip reads the same feed prices", async () => {
    vi.useFakeTimers();
    render(
      <PoolProvider mode="contoh" stocks={DEMO_STOCKS} live={null}>
        <PriceRibbon stocks={DEMO_STOCKS} />
      </PoolProvider>,
    );
    const strip = screen.getByRole("region", { name: "Price strip" });
    expect(within(strip).getAllByText("$182.40").length).toBeGreaterThan(0);
    expect(within(strip).getAllByText("NVDAx").length).toBeGreaterThan(0);
  });
});

describe("latest prices, live mode", () => {
  it("shows the feed's own name, older rounds, and a too-old price as stopped", async () => {
    const now = 1_800_000_000;
    vi.useFakeTimers({ now: now * 1000 });
    const pool = demoPool(DEMO_STOCKS.slice(0, 1), now);
    pool.tokens = pool.tokens.map((t) => ({ ...t, maxPriceAge: 7 * 86_400, updatedAt: now - 8 * 86_400, priceOk: false, price: 0n }));
    pool.feeds = {
      [pool.tokens[0].feed.toLowerCase()]: {
        description: "NVDA / USD",
        history: [
          { round: 1n, price: priceToFeed(180), at: now - 9 * 86_400 },
          { round: 2n, price: priceToFeed(182.4), at: now - 8 * 86_400 },
        ],
      },
    };
    pool.tokens = pool.tokens.map((t) => ({ ...t, round: 2n, answer: priceToFeed(182.4) }));
    readPool.mockResolvedValue(pool);
    render(
      <PoolProvider mode="asli" stocks={DEMO_STOCKS} live={LIVE}>
        <PriceBoard stocks={DEMO_STOCKS} />
      </PoolProvider>,
    );
    await settle();
    const card = within(screen.getByRole("list", { name: "Latest price of each stock" })).getByRole("listitem");
    expect(within(card).getByText("NVDA / USD")).toBeTruthy();
    expect(within(card).getByText("Too old")).toBeTruthy();
    expect(within(card).getByText("8 days ago")).toBeTruthy();
    expect(within(card).getByText("7 days")).toBeTruthy();
    expect(within(card).getByText(/NVDA over the last 2 rounds: from \$180\.00 to \$182\.40/)).toBeTruthy();
    expect(within(card).queryByRole("button", { name: "Try an old price" })).toBeNull();
    expect(screen.getByText(/Read every 30s/)).toBeTruthy();
  });

  it("reads again every 30 seconds and keeps the last prices when a read fails", async () => {
    vi.useFakeTimers();
    readPool.mockResolvedValueOnce(demoPool(DEMO_STOCKS)).mockRejectedValueOnce(new Error("RPC timed out"));
    render(
      <PoolProvider mode="asli" stocks={DEMO_STOCKS} live={LIVE}>
        <PriceBoard stocks={DEMO_STOCKS} />
      </PoolProvider>,
    );
    await settle();
    expect(readPool).toHaveBeenCalledTimes(1);
    await act(async () => {
      vi.advanceTimersByTime(30_000);
    });
    expect(readPool).toHaveBeenCalledTimes(2);
    expect(screen.getByText(/The last read failed \(RPC timed out\)/)).toBeTruthy();
    expect(within(screen.getByRole("list", { name: "Latest price of each stock" })).getAllByRole("listitem")).toHaveLength(3);
  });
});
