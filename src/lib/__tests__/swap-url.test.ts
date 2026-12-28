import { describe, expect, it } from "vitest";
import { parseSwapParams, swapHref } from "@/lib/swap-url";

const SYMBOLS = ["NVDAon", "NVDAx", "TSLAon", "TSLAx"];
const tickerOf = (s: string) => s.replace(/(on|x)$/, "");

describe("swap page address", () => {
  it("reads a token and a side", () => {
    expect(parseSwapParams({ token: "TSLAx", side: "sell" }, SYMBOLS, tickerOf)).toEqual({ symbol: "TSLAx", buying: false });
    expect(parseSwapParams({ token: "tslax" }, SYMBOLS, tickerOf)).toEqual({ symbol: "TSLAx", buying: true });
  });

  it("takes a stock ticker and picks its first token", () => {
    expect(parseSwapParams({ token: "NVDA", side: "buy" }, SYMBOLS, tickerOf)).toEqual({ symbol: "NVDAon", buying: true });
  });

  it("falls back quietly on unknown or repeated values", () => {
    expect(parseSwapParams({ token: "FAKEx", side: "sideways" }, SYMBOLS, tickerOf)).toEqual({ symbol: null, buying: true });
    expect(parseSwapParams({}, SYMBOLS)).toEqual({ symbol: null, buying: true });
    expect(parseSwapParams({ token: ["NVDAx", "TSLAx"], side: ["sell", "buy"] }, SYMBOLS)).toEqual({ symbol: "NVDAx", buying: false });
  });

  it("builds links the page can read back", () => {
    expect(swapHref("TSLAx", false)).toBe("/swap?token=TSLAx&side=sell");
    expect(swapHref("NVDAon")).toBe("/swap?token=NVDAon&side=buy");
  });
});
