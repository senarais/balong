import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { PoolProvider } from "@/components/pool-provider";
import { RegistryProvider } from "@/components/registry-provider";
import { SiteNav } from "@/components/site-nav";
import { SwapWorkspace } from "@/components/swap-workspace";
import { DEMO_STOCKS } from "@/lib/demo-data";

let pathname = "/swap";
vi.mock("next/navigation", () => ({ usePathname: () => pathname }));
vi.mock("@/lib/read-pool", () => ({ readPool: vi.fn() }));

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
  window.history.replaceState(null, "", "/");
});

async function settle() {
  await act(async () => {
    vi.advanceTimersByTime(1100);
  });
}

function renderPage(initial: { symbol: string | null; buying: boolean }) {
  return render(
    <PoolProvider mode="demo" stocks={DEMO_STOCKS} live={null}>
      <RegistryProvider stocks={DEMO_STOCKS} settings={null}>
        <SwapWorkspace stocks={DEMO_STOCKS} mode="demo" initial={initial} />
      </RegistryProvider>
    </PoolProvider>,
  );
}

const stockSelect = () => screen.getByRole("combobox", { name: "Stock" }) as HTMLSelectElement;
const issuer = (name: string) => screen.getByRole("radio", { name: new RegExp(`^${name} by`) }) as HTMLInputElement;

describe("swap page, demo mode", () => {
  it("opens the token and side from the address", async () => {
    vi.useFakeTimers();
    renderPage({ symbol: "TSLAx", buying: false });
    await settle();
    expect(stockSelect().value).toBe("TSLA");
    expect(issuer("TSLAx").checked).toBe(true);
    // Selling: the amount box asks for the stock token.
    expect(screen.getByRole("textbox", { name: "Amount of TSLAx to pay" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Tesla" })).toBeTruthy();
    expect(screen.getByRole("region", { name: "TSLAx facts" })).toBeTruthy();
  });

  it("starts on the first token, buying, without an address choice", async () => {
    vi.useFakeTimers();
    renderPage({ symbol: null, buying: true });
    await settle();
    expect(issuer("NVDAon").checked).toBe(true);
    expect(screen.getByRole("textbox", { name: "Amount of USDC to pay" })).toBeTruthy();
  });

  it("a row's Buy and Sell set the card and the address", async () => {
    vi.useFakeTimers();
    renderPage({ symbol: null, buying: true });
    await settle();
    const table = screen.getByRole("table");
    fireEvent.click(within(table).getByRole("button", { name: "Sell TSLAx" }));
    expect(stockSelect().value).toBe("TSLA");
    expect(issuer("TSLAx").checked).toBe(true);
    expect(screen.getByRole("textbox", { name: "Amount of TSLAx to pay" })).toBeTruthy();
    expect(window.location.pathname + window.location.search).toBe("/swap?token=TSLAx&side=sell");
    expect(within(table).getByRole("button", { name: "Sell TSLAx" }).getAttribute("aria-pressed")).toBe("true");

    fireEvent.click(within(table).getByRole("button", { name: "Buy AAPLon" }));
    expect(stockSelect().value).toBe("AAPL");
    expect(screen.getByRole("textbox", { name: "Amount of USDC to pay" })).toBeTruthy();
    expect(window.location.search).toBe("?token=AAPLon&side=buy");
  });

  it("choices made in the card update the address too", async () => {
    vi.useFakeTimers();
    renderPage({ symbol: "NVDAon", buying: true });
    await settle();
    fireEvent.click(issuer("NVDAx"));
    expect(window.location.search).toBe("?token=NVDAx&side=buy");
    fireEvent.click(screen.getByRole("button", { name: "Switch pay and receive" }));
    expect(window.location.search).toBe("?token=NVDAx&side=sell");
    expect(screen.getByRole("heading", { name: "NVIDIA" })).toBeTruthy();
  });

  it("the stock buttons switch the stock and keep the side", async () => {
    vi.useFakeTimers();
    renderPage({ symbol: "NVDAon", buying: false });
    await settle();
    const group = screen.getByRole("group", { name: "Stock in focus" });
    expect(within(group).getByRole("button", { name: "NVDA" }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(within(group).getByRole("button", { name: "AAPL" }));
    expect(screen.getByRole("heading", { level: 1, name: "Apple" })).toBeTruthy();
    expect(within(group).getByRole("button", { name: "AAPL" }).getAttribute("aria-pressed")).toBe("true");
    expect(window.location.search).toMatch(/^\?token=AAPL(on|x)&side=sell$/);
  });

  it("the chart reads each round from the keyboard", async () => {
    vi.useFakeTimers();
    renderPage({ symbol: "NVDAon", buying: true });
    await settle();
    const chart = screen.getByRole("img", { name: /NVDA price over 24 rounds/ });
    expect(screen.getByText("24 rounds of the NVDA / USD feed")).toBeTruthy();
    fireEvent.keyDown(chart, { key: "ArrowLeft" });
    expect(screen.getByText(/^Round #23 · \$/)).toBeTruthy();
    fireEvent.keyDown(chart, { key: "Home" });
    expect(screen.getByText(/^Round #1 · \$/)).toBeTruthy();
    fireEvent.click(screen.getByRole("radio", { name: "Last 12 rounds" }));
    expect(screen.getByRole("img", { name: /NVDA price over 12 rounds/ })).toBeTruthy();
  });

  it("the market list sorts by price", async () => {
    vi.useFakeTimers();
    renderPage({ symbol: null, buying: true });
    await settle();
    const table = screen.getByRole("table");
    const firstToken = () => within(within(table).getAllByRole("row")[1]).getAllByText(/^(NVDA|TSLA|AAPL)(on|x)/)[0].textContent;
    fireEvent.click(within(table).getByRole("button", { name: "Price" }));
    expect(within(table).getByRole("columnheader", { name: "Price" }).getAttribute("aria-sort")).toBe("ascending");
    expect(firstToken()).toMatch(/^NVDA/);
    fireEvent.click(within(table).getByRole("button", { name: "Price" }));
    expect(firstToken()).toMatch(/^TSLA/);
  });
});

describe("page links", () => {
  it("marks the page you're on", () => {
    pathname = "/swap";
    render(<SiteNav placement="header" />);
    expect(screen.getByRole("link", { name: "Swap" }).getAttribute("aria-current")).toBe("page");
    expect(screen.getByRole("link", { name: "Overview" }).getAttribute("aria-current")).toBeNull();
  });

  it("marks the overview on the home page", () => {
    pathname = "/";
    render(<SiteNav placement="bottom" />);
    expect(screen.getByRole("link", { name: "Overview" }).getAttribute("aria-current")).toBe("page");
  });
});
