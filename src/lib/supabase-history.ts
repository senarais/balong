// Feature 9: the transaction history kept in Supabase (schema "balong", table "transactions").
// Reading uses the public anon key (row level security only allows reading). Writing happens on the
// server only (/api/history/sync) with the service role key, which never reaches the browser.
import { recordToRow, rowToRecord, type HistoryRecord, type HistoryRow } from "@/lib/history";
import type { HistoryReadOptions, HistoryReadResult } from "@/lib/read-history";
import type { LiveSettings } from "@/lib/read-pool";
import type { RegistrySettings } from "@/lib/read-registry";

/** Most rows read for one wallet. */
export const HISTORY_ROW_LIMIT = 500;
/** Blocks copied in one sync run, so a run stays short on a free plan. */
export const SYNC_MAX_BLOCKS = 50_000;

const ADDRESS = /^0x[0-9a-fA-F]{40}$/;

export async function readHistoryRows(
  settings: RegistrySettings,
  pool: string,
  account: string,
  fetcher: typeof fetch = fetch,
): Promise<HistoryRecord[]> {
  if (!ADDRESS.test(account) || !ADDRESS.test(pool)) throw new Error("That wallet address doesn't look right.");
  const who = account.toLowerCase();
  const query = new URLSearchParams({
    select: "*",
    chain_id: `eq.${settings.chainId}`,
    pool: `eq.${pool.toLowerCase()}`,
    or: `(account.eq.${who},recipient.eq.${who})`,
    order: "block_number.desc,log_index.desc",
    limit: String(HISTORY_ROW_LIMIT),
  });
  let res: Response;
  try {
    res = await fetcher(`${settings.url.replace(/\/+$/, "")}/rest/v1/transactions?${query}`, {
      headers: { apikey: settings.anonKey, Authorization: `Bearer ${settings.anonKey}`, "Accept-Profile": "balong" },
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new Error("Supabase could not be reached, or took longer than 15 seconds.");
  }
  if (!res.ok) throw new Error(`The saved history could not be read (HTTP ${res.status}).`);
  const rows = (await res.json()) as HistoryRow[];
  if (!Array.isArray(rows)) throw new Error("The saved history came back in an unexpected shape.");
  return rows.map(rowToRecord).filter((r): r is HistoryRecord => r !== null);
}

export type SyncResult =
  | { status: "skipped"; missing: string[] }
  | { status: "synced"; fromBlock: number; toBlock: number; latest: number; rows: number; caughtUp: boolean }
  | { status: "error"; message: string };

type ServerSupabase = { url: string; serviceKey: string };

function serverHeaders(s: ServerSupabase, write: boolean): Record<string, string> {
  return {
    apikey: s.serviceKey,
    Authorization: `Bearer ${s.serviceKey}`,
    "Accept-Profile": "balong",
    ...(write
      ? { "Content-Profile": "balong", "Content-Type": "application/json", Prefer: "resolution=merge-duplicates,return=minimal" }
      : {}),
  };
}

/**
 * Copies pool events the table doesn't have yet: from the block after the saved cursor (or the
 * configured start block) up to SYNC_MAX_BLOCKS further, then moves the cursor. Safe to run twice:
 * rows are keyed by chain, transaction and log index.
 */
export async function syncHistory(args: {
  live: LiveSettings;
  supabase: ServerSupabase;
  startBlock?: number;
  read: (settings: LiveSettings, options: HistoryReadOptions) => Promise<HistoryReadResult>;
  fetcher?: typeof fetch;
}): Promise<SyncResult> {
  const { live, supabase, read } = args;
  const fetcher = args.fetcher ?? fetch;
  const base = `${supabase.url.replace(/\/+$/, "")}/rest/v1`;
  const pool = live.pool.toLowerCase();
  try {
    const cursorQuery = new URLSearchParams({ select: "last_block", chain_id: `eq.${live.chainId}`, pool: `eq.${pool}` });
    const cursorRes = await fetcher(`${base}/sync_state?${cursorQuery}`, {
      headers: serverHeaders(supabase, false),
      signal: AbortSignal.timeout(15_000),
    });
    if (!cursorRes.ok) return { status: "error", message: `Supabase refused the sync (HTTP ${cursorRes.status}).` };
    const cursorRows = (await cursorRes.json()) as { last_block: number }[];
    const last = Array.isArray(cursorRows) && cursorRows[0] ? Number(cursorRows[0].last_block) : null;
    const fromBlock = last !== null && Number.isFinite(last) ? last + 1 : args.startBlock;

    const result = await read(live, { fromBlock, maxBlocks: SYNC_MAX_BLOCKS });
    if (result.toBlock < result.fromBlock) {
      return { status: "synced", fromBlock: result.fromBlock, toBlock: result.toBlock, latest: result.latest, rows: 0, caughtUp: true };
    }
    if (result.records.length) {
      const res = await fetcher(`${base}/transactions?on_conflict=chain_id,tx_hash,log_index`, {
        method: "POST",
        headers: serverHeaders(supabase, true),
        body: JSON.stringify(result.records.map(recordToRow)),
        signal: AbortSignal.timeout(15_000),
      });
      if (!res.ok) return { status: "error", message: `Supabase didn't save the history (HTTP ${res.status}).` };
    }
    const cursorSave = await fetcher(`${base}/sync_state?on_conflict=chain_id,pool`, {
      method: "POST",
      headers: serverHeaders(supabase, true),
      body: JSON.stringify([{ chain_id: live.chainId, pool, last_block: result.toBlock, updated_at: new Date().toISOString() }]),
      signal: AbortSignal.timeout(15_000),
    });
    if (!cursorSave.ok) return { status: "error", message: `Supabase didn't save the sync point (HTTP ${cursorSave.status}).` };
    return {
      status: "synced",
      fromBlock: result.fromBlock,
      toBlock: result.toBlock,
      latest: result.latest,
      rows: result.records.length,
      caughtUp: result.toBlock >= result.latest,
    };
  } catch (err) {
    const raw = err instanceof Error ? err.message : String(err);
    return { status: "error", message: raw.split("\n")[0].slice(0, 200) };
  }
}
