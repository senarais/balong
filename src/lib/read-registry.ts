// Live mode: reads the official stock list from Supabase (schema "balong", table "stocks") over its
// REST API with the public anon key. Row level security on that table only allows reading.
import type { RegistryEntry, RegistryStatus } from "@/lib/registry";

export type RegistrySettings = {
  url: string;
  anonKey: string;
  chainId: number;
};

type Row = {
  symbol: string;
  ticker: string;
  company: string;
  issuer: string;
  status: string;
  token_address: string | null;
  source_url: string;
  source_label: string | null;
  checked_on: string;
  note: string | null;
};

const STATUSES: RegistryStatus[] = ["verified", "pending", "rejected"];

export async function readRegistry(
  settings: RegistrySettings,
  fetcher: typeof fetch = fetch,
): Promise<RegistryEntry[]> {
  const base = settings.url.replace(/\/+$/, "");
  const query = new URLSearchParams({
    select: "symbol,ticker,company,issuer,status,token_address,source_url,source_label,checked_on,note",
    chain_id: `eq.${settings.chainId}`,
    order: "ticker.asc,symbol.asc",
  });
  let res: Response;
  try {
    res = await fetcher(`${base}/rest/v1/stocks?${query}`, {
      headers: {
        apikey: settings.anonKey,
        Authorization: `Bearer ${settings.anonKey}`,
        "Accept-Profile": "balong",
      },
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new Error("Supabase could not be reached, or took longer than 15 seconds.");
  }
  if (!res.ok) throw new Error(`The stock list could not be read (HTTP ${res.status}).`);
  const rows = (await res.json()) as Row[];
  if (!Array.isArray(rows)) throw new Error("The stock list came back in an unexpected shape.");
  return rows
    .filter((r) => STATUSES.includes(r.status as RegistryStatus))
    .map((r) => ({
      symbol: r.symbol,
      ticker: r.ticker,
      company: r.company,
      issuer: r.issuer,
      status: r.status as RegistryStatus,
      tokenAddress: r.token_address,
      // Only https links are shown; anything else is dropped rather than rendered.
      sourceUrl: /^https:\/\//.test(r.source_url) ? r.source_url : "",
      sourceLabel: r.source_label ?? "Source",
      checkedOn: r.checked_on,
      note: r.note ?? undefined,
    }));
}
