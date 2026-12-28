// The swap page keeps its choice in the address, so a link can open a stock on the right side:
// /swap?token=TSLAx&side=sell. Unknown values fall back quietly instead of breaking the page.
export type SwapPick = { symbol: string; buying: boolean };

type RawParam = string | string[] | undefined;

function first(value: RawParam): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

// `symbols` are the token symbols the page can trade, in display order.
// A stock ticker (NVDA) also works and picks that stock's first token.
export function parseSwapParams(
  params: { token?: RawParam; side?: RawParam },
  symbols: readonly string[],
  tickerOf: (symbol: string) => string = () => "",
): { symbol: string | null; buying: boolean } {
  const side = first(params.side)?.trim().toLowerCase();
  const buying = side !== "sell";
  const wanted = first(params.token)?.trim();
  if (!wanted) return { symbol: null, buying };
  const lower = wanted.toLowerCase();
  const exact = symbols.find((s) => s.toLowerCase() === lower);
  if (exact) return { symbol: exact, buying };
  const byTicker = symbols.find((s) => tickerOf(s).toLowerCase() === lower);
  return { symbol: byTicker ?? null, buying };
}

export function swapHref(symbol: string, buying = true): string {
  const query = new URLSearchParams({ token: symbol, side: buying ? "buy" : "sell" });
  return `/swap?${query.toString()}`;
}
