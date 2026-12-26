import { cn } from "@/lib/utils";

// Round initials badge for a token. Real issuer logos are not copied on purpose.
const tones: Record<string, string> = {
  USDC: "bg-[#2775ca] text-white",
};

export function TokenIcon({ symbol, className }: { symbol: string; className?: string }) {
  const tone = tones[symbol.toUpperCase()] ?? "bg-riak text-lumut-tua";
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex size-8 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold",
        tone,
        className,
      )}
    >
      {symbol.toUpperCase() === "USDC" ? "USDC" : symbol.replace(/[^A-Za-z]/g, "").slice(0, 2).toUpperCase()}
    </span>
  );
}
