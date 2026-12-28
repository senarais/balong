import { describe, expect, it, vi } from "vitest";
import { recordToRow, type HistoryRecord } from "@/lib/history";
import type { HistoryReadResult } from "@/lib/read-history";
import { readHistoryRows, syncHistory } from "@/lib/supabase-history";

const POOL = "0x610178dA211FEF7D417bC0e6FeD39F05609AD788";
const ME = "0xF39Fd6e51aad88F6F4ce6aB8827279cffFb92266";
const live = { rpcUrl: "http://127.0.0.1:8545", chainId: 31337, pool: POOL, usdc: "0x8A791620dd6260079BF849Dc5567aDC3F2FdC318" };
const record: HistoryRecord = {
  chainId: 31337,
  pool: POOL.toLowerCase(),
  txHash: `0x${"ab".repeat(32)}`,
  logIndex: 1,
  block: 50,
  time: 1_798_400_000,
  kind: "buy",
  account: ME.toLowerCase(),
  recipient: ME.toLowerCase(),
  token: `0x${"cd".repeat(20)}`,
  amountIn: 5n,
  amountOut: 7n,
  feeUsdc: 1n,
  price: 9n,
  shares: 0n,
  valueUsdc: 5n,
  payouts: [],
};

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

describe("reading saved history", () => {
  it("asks for one wallet's rows with the anon key and the balong schema", async () => {
    const fetcher = vi.fn(async (...args: [string, RequestInit?]) => (void args, json([recordToRow(record), { kind: "bad" }])));
    const records = await readHistoryRows({ url: "https://x.supabase.co/", anonKey: "anon", chainId: 31337 }, POOL, ME, fetcher as never);
    expect(records).toEqual([record]);
    const [url, init] = fetcher.mock.calls[0];
    const u = new URL(url);
    expect(u.pathname).toBe("/rest/v1/transactions");
    expect(u.searchParams.get("or")).toBe(`(account.eq.${ME.toLowerCase()},recipient.eq.${ME.toLowerCase()})`);
    expect(u.searchParams.get("pool")).toBe(`eq.${POOL.toLowerCase()}`);
    expect((init!.headers as Record<string, string>)["Accept-Profile"]).toBe("balong");
  });

  it("refuses an address that isn't one, and says when Supabase fails", async () => {
    await expect(readHistoryRows({ url: "https://x", anonKey: "a", chainId: 1 }, POOL, "0x12,or=(x)", vi.fn() as never)).rejects.toThrow(
      "doesn't look right",
    );
    await expect(
      readHistoryRows({ url: "https://x", anonKey: "a", chainId: 1 }, POOL, ME, (async () => json({}, 404)) as never),
    ).rejects.toThrow("HTTP 404");
  });
});

describe("syncing pool events into Supabase", () => {
  function server(cursor: number | null) {
    const calls: { url: string; init?: RequestInit }[] = [];
    const fetcher = vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url, init });
      if (url.includes("/sync_state?select")) return json(cursor === null ? [] : [{ last_block: cursor }]);
      return new Response(null, { status: 201 });
    });
    return { fetcher, calls };
  }

  it("starts after the saved block, saves rows and moves the cursor", async () => {
    const { fetcher, calls } = server(40);
    const read = vi.fn(async (): Promise<HistoryReadResult> => ({ records: [record], fromBlock: 41, toBlock: 60, latest: 60 }));
    const result = await syncHistory({ live, supabase: { url: "https://x.supabase.co", serviceKey: "service" }, read, fetcher: fetcher as never });
    expect(read).toHaveBeenCalledWith(live, { fromBlock: 41, maxBlocks: 50_000 });
    expect(result).toEqual({ status: "synced", fromBlock: 41, toBlock: 60, latest: 60, rows: 1, caughtUp: true });
    const upsert = calls.find((c) => c.url.includes("/transactions?on_conflict="))!;
    expect(upsert.init!.method).toBe("POST");
    expect((upsert.init!.headers as Record<string, string>)["Content-Profile"]).toBe("balong");
    expect((upsert.init!.headers as Record<string, string>).Prefer).toContain("merge-duplicates");
    expect(JSON.parse(upsert.init!.body as string)).toEqual([recordToRow(record)]);
    const cursor = calls.find((c) => c.url.includes("/sync_state?on_conflict="))!;
    expect(JSON.parse(cursor.init!.body as string)[0]).toMatchObject({ chain_id: 31337, pool: POOL.toLowerCase(), last_block: 60 });
  });

  it("uses the start block the first time and says when it hasn't caught up", async () => {
    const { fetcher } = server(null);
    const read = vi.fn(async (): Promise<HistoryReadResult> => ({ records: [], fromBlock: 7, toBlock: 50_006, latest: 90_000 }));
    const result = await syncHistory({ live, supabase: { url: "https://x", serviceKey: "s" }, startBlock: 7, read, fetcher: fetcher as never });
    expect(read).toHaveBeenCalledWith(live, { fromBlock: 7, maxBlocks: 50_000 });
    expect(result).toMatchObject({ status: "synced", rows: 0, caughtUp: false });
  });

  it("reports Supabase and chain errors without throwing", async () => {
    const refused = await syncHistory({
      live,
      supabase: { url: "https://x", serviceKey: "s" },
      read: vi.fn(),
      fetcher: (async () => json({}, 401)) as never,
    });
    expect(refused).toEqual({ status: "error", message: "Supabase refused the sync (HTTP 401)." });
    const { fetcher } = server(1);
    const broken = await syncHistory({
      live,
      supabase: { url: "https://x", serviceKey: "s" },
      read: async () => {
        throw new Error("RPC down\nstack");
      },
      fetcher: fetcher as never,
    });
    expect(broken).toEqual({ status: "error", message: "RPC down" });
  });
});
