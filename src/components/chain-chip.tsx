// Form follows GizmoLab UI "Chain Selector" (https://ui.gizmolab.io/components/chain-selector).
// Its license is unclear, so only the shape is followed; the code is our own.
import { cn } from "@/lib/utils";

export function ChainChip({ name, className }: { name: string; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-9 items-center gap-2 rounded-full border border-line bg-surface pr-3 pl-1.5 text-[13px] font-medium",
        className,
      )}
    >
      <span aria-hidden="true" className="grid size-6 shrink-0 place-items-center rounded-full bg-white ring-1 ring-line">
        {/* Ethereum's own diamond (public/logos/SOURCES.md); Sepolia is Ethereum's test network. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logos/chains/ethereum.svg" alt="" width={14} height={14} className="h-3.5 w-auto" />
      </span>
      {name}
    </span>
  );
}
