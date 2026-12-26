// Source: Kibo UI "Ticker" (MIT) https://www.kibo-ui.com/components/ticker
// Changes for Balong: the Avatar dependency is replaced by TokenIcon, the root is a
// <div> (the strip is not clickable), and up/down colors use the palette.
import type { HTMLAttributes, ReactNode } from "react";
import { TokenIcon } from "@/components/token-icon";
import { cn } from "@/lib/utils";

const usd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function Ticker({
  children,
  className,
  ...props
}: HTMLAttributes<HTMLDivElement> & { children: ReactNode }) {
  return (
    <div
      className={cn("inline-flex items-center gap-2 whitespace-nowrap align-middle", className)}
      {...props}
    >
      {children}
    </div>
  );
}

export function TickerIcon({ symbol, className }: { symbol: string; className?: string }) {
  return <TokenIcon symbol={symbol} className={cn("size-7", className)} />;
}

export function TickerSymbol({ symbol, className }: { symbol: string; className?: string }) {
  return <span className={cn("font-medium", className)}>{symbol}</span>;
}

export function TickerPrice({ price, className }: { price: number; className?: string }) {
  return <span className={cn("angka text-tinta-lembut", className)}>{usd.format(price)}</span>;
}

export function TickerPriceChange({ change, className }: { change: number; className?: string }) {
  const up = change >= 0;
  return (
    <span
      className={cn("angka flex items-center gap-0.5", up ? "text-naik" : "text-turun", className)}
    >
      <svg
        aria-hidden="true"
        className={up ? "" : "rotate-180"}
        fill="currentColor"
        height="10"
        viewBox="0 0 24 24"
        width="10"
      >
        <path d="M24 22h-24l12-20z" />
      </svg>
      <span className="sr-only">{up ? "up" : "down"}</span>
      {`${Math.abs(change).toFixed(2)}%`}
    </span>
  );
}
