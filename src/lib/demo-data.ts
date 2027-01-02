// Sample data for demo mode ("mode contoh"). Prices are made up for the demo
// and are NOT market prices.
export type DemoStock = {
  ticker: string;
  name: string;
  /** Tokenized versions of this stock, one per issuer. */
  tokens: { symbol: string; issuer: string }[];
  price: number;
  change24h: number;
};

export const DEMO_STOCKS: DemoStock[] = [
  {
    ticker: "NVDA",
    name: "NVIDIA",
    tokens: [
      { symbol: "NVDAon", issuer: "Ondo" },
      { symbol: "NVDAx", issuer: "xStocks" },
    ],
    price: 182.4,
    change24h: 1.84,
  },
  {
    ticker: "TSLA",
    name: "Tesla",
    tokens: [
      { symbol: "TSLAon", issuer: "Ondo" },
      { symbol: "TSLAx", issuer: "xStocks" },
    ],
    price: 431.1,
    change24h: -0.92,
  },
  {
    ticker: "AAPL",
    name: "Apple",
    tokens: [
      { symbol: "AAPLon", issuer: "Ondo" },
      { symbol: "AAPLx", issuer: "xStocks" },
    ],
    price: 248.7,
    change24h: 0.37,
  },
];
