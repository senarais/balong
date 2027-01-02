// Same math as BalongPool.sol (contracts/contracts/BalongPool.sol), so the site shows
// exactly what the pool will pay. Amounts are integers in token units (bigint).
export const FEE_BPS = 30n; // 0.3%
const BPS = 10_000n;

export const USDC_DECIMALS = 6;
export const STOCK_DECIMALS = 18;
export const FEED_DECIMALS = 8;

const pow10 = (n: number) => 10n ** BigInt(n);
const ceilDiv = (a: bigint, b: bigint) => (a + b - 1n) / b;

export function feeOf(usdcAmount: bigint): bigint {
  return ceilDiv(usdcAmount * FEE_BPS, BPS);
}

export type Quote = { amountOut: bigint; feeUsdc: bigint };

/** USDC in, stock out. The fee is taken from the USDC before converting. */
export function quoteUsdcToStock(
  usdcIn: bigint,
  price: bigint,
  { stockDecimals = STOCK_DECIMALS, feedDecimals = FEED_DECIMALS, usdcDecimals = USDC_DECIMALS } = {},
): Quote {
  if (usdcIn <= 0n || price <= 0n) return { amountOut: 0n, feeUsdc: 0n };
  const feeUsdc = feeOf(usdcIn);
  const amountOut = ((usdcIn - feeUsdc) * pow10(stockDecimals + feedDecimals)) / (price * pow10(usdcDecimals));
  return { amountOut, feeUsdc };
}

/** Stock in, USDC out. The fee is taken from the USDC that comes out. */
export function quoteStockToUsdc(
  stockIn: bigint,
  price: bigint,
  { stockDecimals = STOCK_DECIMALS, feedDecimals = FEED_DECIMALS, usdcDecimals = USDC_DECIMALS } = {},
): Quote {
  if (stockIn <= 0n || price <= 0n) return { amountOut: 0n, feeUsdc: 0n };
  const gross = (stockIn * price * pow10(usdcDecimals)) / pow10(stockDecimals + feedDecimals);
  const feeUsdc = feeOf(gross);
  return { amountOut: gross - feeUsdc, feeUsdc };
}

/** Lowest acceptable output for a slippage tolerance in basis points (50 = 0.5%). */
export function minOut(amountOut: bigint, slippageBps: bigint): bigint {
  return (amountOut * (BPS - slippageBps)) / BPS;
}

/** "12.5" -> 12500000n for 6 decimals. Returns null for anything that is not a plain number. */
export function parseAmount(text: string, decimals: number): bigint | null {
  const clean = text.trim();
  if (!/^\d*(\.\d*)?$/.test(clean) || clean === "" || clean === ".") return null;
  const [whole, frac = ""] = clean.split(".");
  if (frac.length > decimals) return null;
  return BigInt(whole || "0") * pow10(decimals) + BigInt(frac.padEnd(decimals, "0") || "0");
}

/** 12500000n with 6 decimals -> "12.5", cut to `maxFraction` digits. */
export function formatAmount(value: bigint, decimals: number, maxFraction = 6): string {
  const negative = value < 0n;
  const abs = negative ? -value : value;
  const whole = abs / pow10(decimals);
  let frac = (abs % pow10(decimals)).toString().padStart(decimals, "0").slice(0, maxFraction);
  frac = frac.replace(/0+$/, "");
  const wholeText = whole.toLocaleString("en-US");
  return `${negative ? "-" : ""}${wholeText}${frac ? `.${frac}` : ""}`;
}

/** A dollar price like 182.4 -> 18240000000n with 8 decimals (for demo data). */
export function priceToFeed(price: number, feedDecimals = FEED_DECIMALS): bigint {
  return parseAmount(price.toFixed(feedDecimals), feedDecimals) ?? 0n;
}
