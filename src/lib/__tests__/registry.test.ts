import { describe, expect, it, vi } from "vitest";
import { DEMO_STOCKS } from "@/lib/demo-data";
import { demoPool } from "@/lib/pool";
import { readRegistry } from "@/lib/read-registry";
import { demoAddress, demoRegistry, reconcile, tradableSymbols, type RegistryEntry } from "@/lib/registry";

const A = "0x" + "11".repeat(20);
const B = "0x" + "22".repeat(20);
const C = "0x" + "33".repeat(20);
const entry = (over: Partial<RegistryEntry>): RegistryEntry => ({
  symbol: "NVDAon",
  ticker: "NVDA",
  company: "NVIDIA",
  issuer: "Ondo",
  status: "verified",
  tokenAddress: A,
  sourceUrl: "https://docs.ondo.finance/",
  sourceLabel: "Ondo docs",
  checkedOn: "2026-12-27",
  ...over,
});

describe("reconcile the official list with the pool", () => {
  it("gives every state its own case", () => {
    const registry = [
      entry({}),
      entry({ symbol: "TSLAon", ticker: "TSLA", tokenAddress: B }),
      entry({ symbol: "AAPLon", ticker: "AAPL", tokenAddress: C }),
      entry({ symbol: "MSFTon", status: "pending", tokenAddress: null }),
      entry({ symbol: "NVDAX", status: "rejected", tokenAddress: "0x" + "44".repeat(20) }),
    ];
    const pool = [
      { address: A.toUpperCase().replace("0X", "0x"), symbol: "NVDAon", listed: true }, // case differs
      { address: B, symbol: "TSLAon", listed: false },
      { address: "0x" + "55".repeat(20), symbol: "nvdaon", listed: true }, // same name, other address
      { address: "0x" + "66".repeat(20), symbol: "FAKE", listed: true },
      { address: "0x" + "44".repeat(20), symbol: "NVDAX", listed: true }, // refused, though in pool
    ];
    const rows = reconcile(registry, pool);
    const state = Object.fromEntries(rows.map((r) => [r.address ? `${r.symbol}@${r.address.slice(2, 4)}` : r.symbol, r.state]));
    expect(state).toEqual({
      "NVDAon@11": "tradable",
      "TSLAon@22": "paused",
      "AAPLon@33": "not-in-pool",
      MSFTon: "pending",
      "NVDAX@44": "rejected",
      "nvdaon@55": "look-alike",
      "FAKE@66": "unconfirmed",
    });
    expect(rows.find((r) => r.symbol === "FAKE")?.issuer).toBe("Unknown issuer");
    expect([...tradableSymbols(rows)]).toEqual(["NVDAon"]);
  });

  it("never trades a pending entry even when the pool holds it", () => {
    const rows = reconcile([entry({ status: "pending" })], [{ address: A, symbol: "NVDAon", listed: true }]);
    expect(rows).toHaveLength(1);
    expect(rows[0].state).toBe("pending");
    expect(tradableSymbols(rows).size).toBe(0);
  });

  it("demo list matches the demo pool by address", () => {
    const rows = reconcile(
      demoRegistry(DEMO_STOCKS),
      demoPool(DEMO_STOCKS).tokens.map((t) => ({ address: t.address, symbol: t.symbol, listed: t.listed })),
    );
    expect(rows.filter((r) => r.state === "tradable")).toHaveLength(6);
    expect(rows.map((r) => r.state).sort()).toEqual([...Array(6).fill("tradable"), "pending", "rejected"].sort());
    expect(demoAddress("NVDAon")).toMatch(/^0x[0-9a-fA-F]{40}$/);
    expect(demoAddress("NVDAon")).toBe(demoAddress("NVDAon"));
  });
});

describe("read the list from Supabase", () => {
  const settings = { url: "https://demo.supabase.co/", anonKey: "public-anon", chainId: 11155111 };

  it("asks the balong schema for this chain and keeps only safe values", async () => {
    const fetcher = vi.fn(async () =>
      new Response(
        JSON.stringify([
          { symbol: "NVDAon", ticker: "NVDA", company: "NVIDIA", issuer: "Ondo", status: "verified", token_address: A, source_url: "https://docs.ondo.finance/", source_label: null, checked_on: "2026-12-27", note: null },
          { symbol: "BAD", ticker: "B", company: "B", issuer: "B", status: "maybe", token_address: null, source_url: "https://x.y", source_label: "x", checked_on: "2026-12-27", note: null },
          { symbol: "JS", ticker: "J", company: "J", issuer: "J", status: "pending", token_address: null, source_url: "javascript:alert(1)", source_label: "x", checked_on: "2026-12-27", note: "n" },
        ]),
        { status: 200 },
      ),
    );
    const list = await readRegistry(settings, fetcher as unknown as typeof fetch);
    const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(url.startsWith("https://demo.supabase.co/rest/v1/stocks?")).toBe(true);
    expect(new URL(url).searchParams.get("chain_id")).toBe("eq.11155111");
    expect((init.headers as Record<string, string>)["Accept-Profile"]).toBe("balong");
    expect(list.map((e) => e.symbol)).toEqual(["NVDAon", "JS"]);
    expect(list[0].sourceLabel).toBe("Source");
    expect(list[1].sourceUrl).toBe("");
  });

  it("throws a plain message when Supabase refuses", async () => {
    const fetcher = vi.fn(async () => new Response("no", { status: 401 }));
    await expect(readRegistry(settings, fetcher as unknown as typeof fetch)).rejects.toThrow(
      "The stock list could not be read (HTTP 401).",
    );
  });
});

describe("Supabase that can't be reached", () => {
  it("says so in plain words", async () => {
    const fetcher = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    });
    await expect(
      readRegistry({ url: "https://x.supabase.co", anonKey: "a", chainId: 1 }, fetcher as unknown as typeof fetch),
    ).rejects.toThrow("Supabase could not be reached, or took longer than 15 seconds.");
  });
});

describe("sample list sources", () => {
  it("points each confirmed Ondo token to its own Ondo page", () => {
    const list = demoRegistry(DEMO_STOCKS);
    for (const symbol of ["NVDAon", "TSLAon", "AAPLon"]) {
      const e = list.find((x) => x.symbol === symbol)!;
      expect(e.sourceUrl).toBe(`https://app.ondo.finance/assets/${symbol.toLowerCase()}`);
    }
    const aapl = list.find((x) => x.symbol === "AAPLon")!;
    expect(aapl.sourceLabel).toBe("Ondo asset page");
    expect(aapl.checkedOn).toBe("2026-12-27");
  });

  it("marks the Ondo pages that could not be opened as not checked yet", () => {
    const list = demoRegistry(DEMO_STOCKS);
    for (const symbol of ["NVDAon", "TSLAon"]) {
      const e = list.find((x) => x.symbol === symbol)!;
      expect(e.sourceLabel).toBe("Ondo asset page (not checked yet)");
      expect(e.checkedOn).toBe("");
      expect(e.note).toMatch(/not checked yet/);
    }
    expect(list.find((x) => x.symbol === "NVDAx")!.sourceUrl).toBe("https://xstocks.fi/us/products");
  });
});
