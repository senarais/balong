import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { PoolProvider } from "@/components/pool-provider";
import { RegistryProvider } from "@/components/registry-provider";
import { IssuerCompare } from "@/components/issuer-compare";
import { StockDirectory } from "@/components/stock-directory";
import { SwapCard } from "@/components/swap-card";
import { DEMO_STOCKS } from "@/lib/demo-data";
import { demoPool } from "@/lib/pool";
import { demoRegistry } from "@/lib/registry";

const readPool = vi.fn();
const readRegistry = vi.fn();
vi.mock("@/lib/read-pool", () => ({ readPool: (...args: unknown[]) => readPool(...args) }));
vi.mock("@/lib/read-registry", () => ({ readRegistry: (...args: unknown[]) => readRegistry(...args) }));

const live = { rpcUrl: "http://127.0.0.1:8545", chainId: 31337, pool: "0x" + "1".repeat(40), usdc: "0x" + "2".repeat(40) };
const settings = { url: "https://demo.supabase.co", anonKey: "anon", chainId: 31337 };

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
  readPool.mockReset();
  readRegistry.mockReset();
});

// Every issuer token the swap card offers: pick each stock, then read its issuer choices (feature 4).
const swapOptions = () => {
  const select = screen.getAllByLabelText("Stock")[0] as HTMLSelectElement;
  const tickers = within(select)
    .getAllByRole("option")
    .map((o) => (o as HTMLOptionElement).value);
  return tickers.flatMap((ticker) => {
    fireEvent.change(select, { target: { value: ticker } });
    return within(screen.getByRole("radiogroup", { name: `Issuer of ${ticker}` }))
      .getAllByRole("radio")
      .map((r) => (r as HTMLInputElement).value);
  });
};

describe("official stock list", () => {
  it("demo mode shows every status and the issuer filter works", () => {
    render(
      <PoolProvider mode="contoh" stocks={DEMO_STOCKS} live={null}>
        <RegistryProvider stocks={DEMO_STOCKS} settings={null}>
          <StockDirectory />
        </RegistryProvider>
      </PoolProvider>,
    );
    expect(screen.getByText("Sample list")).toBeTruthy();
    const table = screen.getByRole("table");
    expect(within(table).getAllByText("Tradable")).toHaveLength(6);
    expect(within(table).getByText("Being checked")).toBeTruthy();
    expect(within(table).getByText("Refused")).toBeTruthy();
    // NVDAon and TSLAon: their Ondo pages could not be opened, so no check date is claimed.
    expect(within(table).getAllByText("Not checked yet")).toHaveLength(2);
    expect(within(table).getAllByText("Ondo asset page (not checked yet)")).toHaveLength(2);

    fireEvent.click(screen.getByRole("button", { name: /^xStocks/ }));
    expect(within(table).queryByText("NVDAon")).toBeNull();
    expect(within(table).getByText("NVDAx")).toBeTruthy();
    expect(screen.getByRole("button", { name: /^xStocks/ }).getAttribute("aria-pressed")).toBe("true");

    fireEvent.click(screen.getByRole("button", { name: /^Token/ }));
    expect(within(table).getAllByRole("columnheader")[0].getAttribute("aria-sort")).toBe("ascending");
  });

  it("live mode hides a look-alike from the swap card", async () => {
    const pool = demoPool(DEMO_STOCKS);
    // The pool also holds a token named NVDAon at an address the list doesn't confirm.
    pool.tokens.push({ ...pool.tokens[0], address: "0x" + "9".repeat(40) });
    readPool.mockResolvedValue(pool);
    // The list confirms only NVDAon and TSLAx.
    readRegistry.mockResolvedValue(demoRegistry(DEMO_STOCKS).filter((e) => e.symbol === "NVDAon" || e.symbol === "TSLAx"));
    render(
      <PoolProvider mode="asli" stocks={DEMO_STOCKS} live={live}>
        <RegistryProvider stocks={DEMO_STOCKS} settings={settings}>
          <SwapCard stocks={DEMO_STOCKS} mode="asli" />
          <StockDirectory />
        </RegistryProvider>
      </PoolProvider>,
    );
    await waitFor(() => expect(screen.getByText("From Supabase")).toBeTruthy());
    await waitFor(() => expect(screen.getAllByText("Look-alike").length).toBeGreaterThan(0));
    expect(screen.getAllByRole("alert")[0].textContent).toContain("5 tokens in the pool are not confirmed");
    // Pool tokens the list doesn't name show as "Not on the list".
    expect(within(screen.getByRole("table")).getAllByText("Not on the list")).toHaveLength(4);
    expect(swapOptions()).toEqual(["NVDAon", "TSLAx"]);
  });

  it("live mode offers nothing when the list can't be read", async () => {
    readPool.mockResolvedValue(demoPool(DEMO_STOCKS));
    readRegistry.mockRejectedValue(new Error("The stock list could not be read (HTTP 404)."));
    render(
      <PoolProvider mode="asli" stocks={DEMO_STOCKS} live={live}>
        <RegistryProvider stocks={DEMO_STOCKS} settings={settings}>
          <SwapCard stocks={DEMO_STOCKS} mode="asli" />
          <StockDirectory />
        </RegistryProvider>
      </PoolProvider>,
    );
    await waitFor(() => expect(screen.getByText("Couldn't check the official list.")).toBeTruthy());
    expect(screen.getByText(/No confirmed stock token is tradable/)).toBeTruthy();
    readRegistry.mockResolvedValue(demoRegistry(DEMO_STOCKS));
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(swapOptions()).toHaveLength(6));
  });

  it("live pool without list settings keeps the swap card unfiltered and says so", async () => {
    readPool.mockResolvedValue(demoPool(DEMO_STOCKS));
    render(
      <PoolProvider mode="asli" stocks={DEMO_STOCKS} live={live}>
        <RegistryProvider stocks={DEMO_STOCKS} settings={null}>
          <SwapCard stocks={DEMO_STOCKS} mode="asli" />
          <StockDirectory />
        </RegistryProvider>
      </PoolProvider>,
    );
    expect(screen.getByText(/the list's settings are missing/)).toBeTruthy();
    expect(swapOptions()).toHaveLength(6);
    expect(readRegistry).not.toHaveBeenCalled();
  });
});

describe("many issuers for one stock", () => {
  it("the swap card picks the stock first, then the issuer, with each issuer's pool depth", () => {
    render(
      <PoolProvider mode="contoh" stocks={DEMO_STOCKS} live={null}>
        <RegistryProvider stocks={DEMO_STOCKS} settings={null}>
          <SwapCard stocks={DEMO_STOCKS} mode="contoh" />
        </RegistryProvider>
      </PoolProvider>,
    );
    const group = screen.getByRole("radiogroup", { name: "Issuer of NVDA" });
    expect(within(group).getByText("In pool 420")).toBeTruthy();
    expect(within(group).getByText("In pool 380")).toBeTruthy();
    fireEvent.click(screen.getByRole("radio", { name: "NVDAx by xStocks" }));
    expect(screen.getByText("xStocks", { selector: "dd" })).toBeTruthy();
    // Asking for more than the pool holds of this issuer shows it on the issuer card.
    fireEvent.change(screen.getByLabelText("Amount of USDC to pay"), { target: { value: "75000" } });
    expect(within(group).getByText("Pool has only 380")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Stock"), { target: { value: "TSLA" } });
    expect(screen.getByRole("radiogroup", { name: "Issuer of TSLA" })).toBeTruthy();
    expect((screen.getByRole("radio", { name: "TSLAon by Ondo" }) as HTMLInputElement).checked).toBe(true);
  });

  it("compares the issuers of each stock and flags a confirmed issuer missing from the pool", async () => {
    const pool = demoPool(DEMO_STOCKS);
    const i = pool.tokens.findIndex((t) => t.symbol === "AAPLx");
    pool.tokens[i] = { ...pool.tokens[i], address: "0x" + "9".repeat(40) };
    readPool.mockResolvedValue(pool);
    readRegistry.mockResolvedValue(demoRegistry(DEMO_STOCKS));
    render(
      <PoolProvider mode="asli" stocks={DEMO_STOCKS} live={live}>
        <RegistryProvider stocks={DEMO_STOCKS} settings={settings}>
          <IssuerCompare stocks={DEMO_STOCKS} />
        </RegistryProvider>
      </PoolProvider>,
    );
    await waitFor(() => expect(screen.getByText(/checked against the official list/)).toBeTruthy());
    const apple = screen.getByRole("list", { name: "AAPL issuer tokens" });
    expect(within(apple).getByText("Look-alike")).toBeTruthy();
    // Each token that can be swapped opens the swap page with it picked; a look-alike gets no link.
    const nvidia = screen.getByRole("list", { name: "NVDA issuer tokens" });
    expect(within(nvidia).getByRole("link", { name: "Swap NVDAx" }).getAttribute("href")).toBe("/swap?token=NVDAx&side=buy");
    expect(within(apple).queryByRole("link", { name: "Swap AAPLx" })).toBeNull();
    expect(screen.getByText("xStocks's AAPLx is confirmed but not in the pool yet.")).toBeTruthy();
    expect(screen.getByText("Every issuer of NVDA can be swapped at one price.")).toBeTruthy();
    // AAPL has a gap, so it shows the gap instead of the all-clear line.
    expect(screen.queryByText(/issuers of AAPL can be swapped/)).toBeNull();
  });
});
