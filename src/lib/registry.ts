// The list of official, confirmed tokenized stocks (feature 3).
//
// The registry says which token contracts are the real ones, who issued them and where that was
// checked. The pool contract says which tokens it trades. A token is tradable only when both agree
// on the same address: a token the pool holds but the registry doesn't confirm, or a token whose
// symbol matches a confirmed one at another address (a look-alike), is never offered for swapping.
import { getAddress, keccak256, toHex } from "viem";
import type { DemoStock } from "@/lib/demo-data";

export type RegistryStatus = "verified" | "pending" | "rejected";

export type RegistryEntry = {
  symbol: string;
  ticker: string;
  company: string;
  issuer: string;
  status: RegistryStatus;
  /** Token contract on the pool's chain. Pending entries may not have one yet. */
  tokenAddress: string | null;
  /** The issuer's own page (or a public tracker) that was checked. */
  sourceUrl: string;
  sourceLabel: string;
  /** YYYY-MM-DD, or empty when the source could not be checked yet. */
  checkedOn: string;
  note?: string;
};

/** The pool side of the check: what the contract holds and whether it still trades it. */
export type PoolListing = { address: string; symbol: string; listed: boolean };

export type DirectoryState =
  | "tradable" // confirmed and listed in the pool at the same address
  | "not-in-pool" // confirmed, but the pool doesn't hold it yet
  | "paused" // confirmed and in the pool, but the pool has unlisted it
  | "pending" // still being checked
  | "rejected" // checked and refused
  | "unconfirmed" // the pool holds it, the registry doesn't confirm it
  | "look-alike"; // same symbol as a confirmed token, different address

export type DirectoryRow = {
  key: string;
  symbol: string;
  ticker: string;
  company: string;
  issuer: string;
  address: string | null;
  state: DirectoryState;
  entry: RegistryEntry | null;
};

const same = (a: string | null | undefined, b: string | null | undefined) =>
  !!a && !!b && a.toLowerCase() === b.toLowerCase();

/** Lines up the registry with the pool. Every registry entry and every pool token gets one row. */
export function reconcile(registry: RegistryEntry[], pool: PoolListing[]): DirectoryRow[] {
  const rows: DirectoryRow[] = [];
  const matched = new Set<string>();
  for (const entry of registry) {
    const inPool = pool.find((p) => same(p.address, entry.tokenAddress));
    if (inPool) matched.add(inPool.address.toLowerCase());
    let state: DirectoryState;
    if (entry.status !== "verified") state = entry.status;
    else if (!inPool) state = "not-in-pool";
    else state = inPool.listed ? "tradable" : "paused";
    rows.push({
      key: `r:${entry.symbol}:${entry.tokenAddress ?? "none"}`,
      symbol: entry.symbol,
      ticker: entry.ticker,
      company: entry.company,
      issuer: entry.issuer,
      address: entry.tokenAddress,
      state,
      entry,
    });
  }
  for (const token of pool) {
    if (matched.has(token.address.toLowerCase())) continue;
    const twin = registry.find((e) => e.status === "verified" && e.symbol.toLowerCase() === token.symbol.toLowerCase());
    rows.push({
      key: `p:${token.address}`,
      symbol: token.symbol,
      ticker: twin?.ticker ?? token.symbol,
      company: twin?.company ?? "Unknown",
      issuer: "Unknown issuer",
      address: token.address,
      state: twin ? "look-alike" : "unconfirmed",
      entry: null,
    });
  }
  return rows;
}

/** Symbols that may be offered in the swap card. */
export function tradableSymbols(rows: DirectoryRow[]): Set<string> {
  return new Set(rows.filter((r) => r.state === "tradable").map((r) => r.symbol));
}

export const STATE_ORDER: DirectoryState[] = [
  "look-alike",
  "unconfirmed",
  "tradable",
  "paused",
  "not-in-pool",
  "pending",
  "rejected",
];

/** A made-up but stable address for a demo token, so demo mode can match registry and pool by address. */
export function demoAddress(label: string): string {
  return getAddress(keccak256(toHex(`balong-demo:${label}`)).slice(0, 42));
}

// Where each issuer's tokens were checked (27 Dec 2026).
// Ondo: each token has its own page on Ondo's app (app.ondo.finance/assets/<symbol>). Only the
// AAPLon page could be read directly. The NVDAon and TSLAon pages are blocked by region from where
// this was built, so those two are marked "not checked yet" (no date) until someone opens them.
// MSFTon is a sample entry still "being checked", so it points to Ondo's general docs instead.
const ONDO_UNCHECKED = new Set(["NVDAon", "TSLAon"]);
const ondoAssetPage = (symbol: string) =>
  ONDO_UNCHECKED.has(symbol)
    ? {
        sourceUrl: `https://app.ondo.finance/assets/${symbol.toLowerCase()}`,
        sourceLabel: "Ondo asset page (not checked yet)",
        checkedOn: "",
        note: "The Ondo page for this token could not be opened from here, so it is not checked yet.",
      }
    : {
        sourceUrl: `https://app.ondo.finance/assets/${symbol.toLowerCase()}`,
        sourceLabel: "Ondo asset page",
      };
const ONDO_DOCS = {
  sourceUrl: "https://docs.ondo.finance/ondo-global-markets/overview",
  sourceLabel: "Ondo Global Markets docs",
};
const XSTOCKS_SOURCE = { sourceUrl: "https://xstocks.fi/us/products", sourceLabel: "xStocks product list" };
const CHECKED_ON = "2026-12-27";

/**
 * Demo registry: the six test tokens of the pool, confirmed, plus one entry still being checked and
 * one refused look-alike, so every status can be seen. Addresses are made up (see demoAddress).
 */
export function demoRegistry(stocks: DemoStock[]): RegistryEntry[] {
  const confirmed: RegistryEntry[] = stocks.flatMap((s) =>
    s.tokens.map((t) => ({
      symbol: t.symbol,
      ticker: s.ticker,
      company: s.name,
      issuer: t.issuer,
      status: "verified" as const,
      tokenAddress: demoAddress(t.symbol),
      checkedOn: CHECKED_ON,
      ...(t.issuer === "Ondo" ? ondoAssetPage(t.symbol) : XSTOCKS_SOURCE),
    })),
  );
  return [
    ...confirmed,
    {
      symbol: "MSFTon",
      ticker: "MSFT",
      company: "Microsoft",
      issuer: "Ondo",
      status: "pending",
      tokenAddress: null,
      ...ONDO_DOCS,
      checkedOn: CHECKED_ON,
      note: "Sample entry: waiting for a test price feed before it can be listed.",
    },
    {
      symbol: "NVDAX",
      ticker: "NVDA",
      company: "NVIDIA",
      issuer: "Not an issuer",
      status: "rejected",
      tokenAddress: demoAddress("look-alike NVDAX"),
      ...XSTOCKS_SOURCE,
      checkedOn: CHECKED_ON,
      note: "Sample entry: a look-alike name that is not on xStocks' own list.",
    },
  ];
}
