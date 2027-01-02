import { cn } from "@/lib/utils";

// Real token logos, served from public/logos (sources in public/logos/SOURCES.md). The symbol must match
// exactly, case included, so a look-alike such as "NVDAX" or "nvdaon" never borrows the real logo.
export const TOKEN_LOGOS: Readonly<Record<string, string>> = {
  USDC: "/logos/tokens/USDC.svg",
  NVDAx: "/logos/tokens/NVDAx.svg",
  TSLAx: "/logos/tokens/TSLAx.svg",
  AAPLx: "/logos/tokens/AAPLx.svg",
  NVDAon: "/logos/tokens/NVDAon.webp",
  TSLAon: "/logos/tokens/TSLAon.png",
  AAPLon: "/logos/tokens/AAPLon.png",
};

export function tokenLogo(symbol: string): string | undefined {
  return Object.prototype.hasOwnProperty.call(TOKEN_LOGOS, symbol) ? TOKEN_LOGOS[symbol] : undefined;
}

export function TokenIcon({ symbol, className }: { symbol: string; className?: string }) {
  const logo = tokenLogo(symbol);
  if (logo) {
    return (
      // Plain img on purpose: small static files that must be shown exactly as published.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={logo}
        alt=""
        aria-hidden="true"
        data-token-logo={symbol}
        width={32}
        height={32}
        decoding="async"
        className={cn("inline-block size-8 shrink-0 object-contain", className)}
      />
    );
  }
  // No real logo (or an unknown or look-alike token): a plain initials badge.
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-foam text-[11px] font-semibold text-moss-dark",
        className,
      )}
    >
      {symbol.replace(/[^A-Za-z]/g, "").slice(0, 2).toUpperCase()}
    </span>
  );
}
