// One colour per stock, used wherever the landing shows that stock (coins, swap panel, pool tank).
// Values are the illustration accents of the chosen DESIGN.md. Black text is readable on each of them.
const COLORS: Record<string, string> = {
  NVDA: "#00a87e",
  TSLA: "#e61e49",
  AAPL: "#ec7e00",
};

/** For stocks added later, until they get a colour of their own. */
const SPARE = ["#b09000", "#007bc2", "#936d62"];

/** USDC, the one reserve every stock shares. */
export const USDC_COLOR = "#494fdf";

export function stockColor(ticker: string): string {
  const known = COLORS[ticker];
  if (known) return known;
  let sum = 0;
  for (const letter of ticker) sum += letter.charCodeAt(0);
  return SPARE[sum % SPARE.length];
}
