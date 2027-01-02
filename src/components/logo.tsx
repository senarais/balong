import { cn } from "@/lib/utils";

export function Logo({ className, inverted = false }: { className?: string; inverted?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2 text-[20px] font-semibold", className)}>
      <svg aria-hidden="true" viewBox="0 0 28 28" className="size-7">
        <circle cx="14" cy="14" r="13" fill={inverted ? "var(--deep-text)" : "var(--moss)"} />
        <circle cx="14" cy="14" r="8.5" fill="none" stroke={inverted ? "var(--deep)" : "var(--foam)"} strokeWidth="1.6" />
        <circle cx="14" cy="14" r="4" fill={inverted ? "var(--deep)" : "var(--foam)"} />
      </svg>
      <span>balong</span>
    </span>
  );
}
