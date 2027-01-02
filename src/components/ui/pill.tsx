// Source: Kibo UI "Pill" (MIT) https://www.kibo-ui.com/components/pill
// Copied from github.com/haydenbleasel/kibo (packages/pill), trimmed to the parts Balong uses.
// Changes: a toggle button instead of a shadcn Badge (aria-pressed), Balong palette, and a count
// shown the way PillStatus shows its leading label.
import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

export type PillProps = ButtonHTMLAttributes<HTMLButtonElement> & { pressed?: boolean; count?: number };

export const Pill = ({ pressed = false, count, className, children, ...props }: PillProps) => (
  <button
    type="button"
    aria-pressed={pressed}
    className={cn(
      "inline-flex h-9 cursor-pointer items-center gap-2 rounded-full border px-3.5 text-[14px] transition",
      pressed
        ? "border-moss bg-moss text-white"
        : "border-line bg-surface text-ink hover:border-moss/60 hover:bg-foam/50",
      className,
    )}
    {...props}
  >
    {children}
    {count !== undefined && (
      <span className={cn("figure rounded-full px-1.5 text-[12px]", pressed ? "bg-white/20" : "bg-mist text-ink-soft")}>
        {count}
      </span>
    )}
  </button>
);
