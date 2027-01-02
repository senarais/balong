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
        ? "border-lumut bg-lumut text-white"
        : "border-garis bg-permukaan text-tinta hover:border-lumut/60 hover:bg-riak/50",
      className,
    )}
    {...props}
  >
    {children}
    {count !== undefined && (
      <span className={cn("angka rounded-full px-1.5 text-[12px]", pressed ? "bg-white/20" : "bg-kabut text-tinta-lembut")}>
        {count}
      </span>
    )}
  </button>
);
