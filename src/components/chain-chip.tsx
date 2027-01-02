// Form follows GizmoLab UI "Chain Selector" (https://ui.gizmolab.io/components/chain-selector).
// Its license is unclear, so only the shape is followed; the code is our own.
import { cn } from "@/lib/utils";

export function ChainChip({ name, className }: { name: string; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-9 items-center gap-2 rounded-full border border-garis bg-permukaan pr-3 pl-1.5 text-[13px] font-medium",
        className,
      )}
    >
      <svg aria-hidden="true" viewBox="0 0 24 24" className="size-6">
        <circle cx="12" cy="12" r="12" fill="#627eea" />
        <path d="M12 4l-5 8.2 5 3 5-3L12 4zm0 12.2l-5-3L12 20l5-6.8-5 3z" fill="#fff" />
      </svg>
      {name}
    </span>
  );
}
