import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MotionGlobalConfig } from "motion/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { LiquiditySection } from "@/components/liquidity-section";
import { PoolProvider } from "@/components/pool-provider";
import { SwapCard } from "@/components/swap-card";
import { WalletButton } from "@/components/wallet-button";
import { WalletProvider } from "@/components/wallet-provider";
import { DEMO_STOCKS } from "@/lib/demo-data";
import { demoPool } from "@/lib/pool";

const readPool = vi.fn();
vi.mock("@/lib/read-pool", () => ({ readPool: (...args: unknown[]) => readPool(...args) }));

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
  readPool.mockReset();
});

const run = async (ms = 1000) => {
  await act(async () => {
    vi.advanceTimersByTime(ms);
  });
};

function DemoPage() {
  return (
    <PoolProvider mode="contoh" stocks={DEMO_STOCKS} live={null}>
      <WalletProvider live={null}>
        <WalletButton />
        <SwapCard stocks={DEMO_STOCKS} mode="contoh" />
        <LiquiditySection />
      </WalletProvider>
    </PoolProvider>
  );
}

describe("wallet (demo mode)", () => {
  it("starts with the sample wallet connected, and can disconnect and connect again", async () => {
    vi.useFakeTimers();
    render(<DemoPage />);
    const chip = screen.getByRole("button", { name: /^Wallet 0xBa10…7000/ });
    expect(screen.getAllByText("Balance 10,000 USDC").length).toBe(2); // swap card and liquidity card

    fireEvent.click(chip);
    const menu = screen.getByRole("menu", { name: "Wallet" });
    expect(within(menu).getByText("Made-up address, demo mode only")).toBeTruthy();
    fireEvent.click(within(menu).getByRole("menuitem", { name: "Disconnect" }));

    // Disconnected: no balances, and every action button asks to connect first.
    const connectButtons = screen.getAllByRole("button", { name: "Connect wallet" });
    expect(connectButtons.length).toBe(4); // header, swap card, liquidity card, your position
    expect(screen.queryAllByText("Balance 10,000 USDC")).toEqual([]);
    expect(screen.getByText("Needs a wallet")).toBeTruthy();

    fireEvent.click(connectButtons[1]);
    const dialog = screen.getByRole("dialog", { name: "Connect a wallet" });
    const browserWallet = within(dialog).getByRole("button", { name: /MetaMask or browser wallet/ }) as HTMLButtonElement;
    expect(browserWallet.disabled).toBe(true); // live mode only
    fireEvent.click(within(dialog).getByRole("button", { name: /Sample wallet/ }));
    expect(within(dialog).getByText("Connecting…")).toBeTruthy();
    await run(700);

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("button", { name: /^Wallet 0xBa10…7000/ })).toBeTruthy();
    expect(screen.getAllByText("Balance 10,000 USDC").length).toBe(2); // swap card and liquidity card
    expect(screen.getByText("Sample wallet")).toBeTruthy();
  });

  it("still swaps in demo mode with the reconnected sample wallet", async () => {
    vi.useFakeTimers();
    render(<DemoPage />);
    fireEvent.change(screen.getByLabelText("Amount of USDC to pay"), { target: { value: "100" } });
    fireEvent.click(screen.getByRole("button", { name: "Swap (demo)" }));
    await run(1300);
    expect(screen.getByText("Simulated swap done.")).toBeTruthy();
    expect(screen.getAllByText("Balance 9,900 USDC").length).toBe(2); // swap card and liquidity card
  });

  it("closes the connect dialog with Escape", () => {
    render(<DemoPage />);
    fireEvent.click(screen.getByRole("button", { name: /^Wallet 0xBa10/ }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Disconnect" }));
    fireEvent.click(screen.getAllByRole("button", { name: "Connect wallet" })[0]);
    expect(screen.getByRole("dialog")).toBeTruthy();
    fireEvent.keyDown(document, { key: "Escape" });
    return vi.waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });
});

describe("wallet (live mode)", () => {
  it("asks to connect before swapping or adding, and says when the browser has no wallet", async () => {
    readPool.mockResolvedValue(demoPool(DEMO_STOCKS));
    const live = {
      rpcUrl: "http://rpc.invalid",
      chainId: 31337,
      pool: "0x610178dA211FEF7D417bC0e6FeD39F05609AD788",
      usdc: "0x8A791620dd6260079BF849Dc5567aDC3F2FdC318",
    };
    render(
      <PoolProvider mode="asli" stocks={DEMO_STOCKS} live={live}>
        <WalletProvider live={live}>
          <WalletButton />
          <SwapCard stocks={DEMO_STOCKS} mode="asli" />
          <LiquiditySection />
        </WalletProvider>
      </PoolProvider>,
    );
    expect(await screen.findByText("651,589")).toBeTruthy();
    const buttons = await screen.findAllByRole("button", { name: "Connect wallet" });
    expect(buttons.length).toBeGreaterThanOrEqual(3);
    expect(screen.queryByText(/Simulated/)).toBeNull();
    fireEvent.click(buttons[0]);
    const dialog = screen.getByRole("dialog", { name: "Connect a wallet" });
    expect(within(dialog).getByText("Balong works on Local test chain.")).toBeTruthy();
    expect(within(dialog).getByText("No wallet found in this browser")).toBeTruthy();
    expect(within(dialog).getByText(/Install a browser wallet such as MetaMask/)).toBeTruthy();
  });
});
