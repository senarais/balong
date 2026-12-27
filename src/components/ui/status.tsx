// Source: Kibo UI "Status" (MIT) https://www.kibo-ui.com/components/status
// Copied from github.com/haydenbleasel/kibo (packages/status). Changes: no shadcn Badge (a plain
// pill instead), the four states map to the stock list's states and use the Balong palette, and the
// ping animation stops for people who prefer reduced motion.
import type { HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

export type StatusTone = "ok" | "wait" | "off" | "alert";

export type StatusProps = HTMLAttributes<HTMLSpanElement> & { tone: StatusTone };

export const Status = ({ className, tone, ...props }: StatusProps) => (
  <span
    className={cn(
      "group inline-flex items-center gap-2 rounded-full px-2.5 py-1 text-[13px] font-medium whitespace-nowrap",
      tone,
      tone === "ok" && "bg-riak text-lumut-tua",
      tone === "wait" && "bg-koi-muda text-koi-tua",
      tone === "off" && "bg-kabut text-tinta-lembut",
      tone === "alert" && "bg-turun/10 text-turun",
      className,
    )}
    {...props}
  />
);

export const StatusIndicator = ({ className, ...props }: HTMLAttributes<HTMLSpanElement>) => (
  <span aria-hidden="true" className={cn("relative flex size-2", className)} {...props}>
    <span
      className={cn(
        "absolute inline-flex h-full w-full rounded-full opacity-75 motion-safe:animate-ping",
        "group-[.ok]:bg-naik group-[.wait]:bg-koi group-[.off]:hidden group-[.alert]:bg-turun",
      )}
    />
    <span
      className={cn(
        "relative inline-flex size-2 rounded-full",
        "group-[.ok]:bg-naik group-[.wait]:bg-koi group-[.off]:bg-tinta-lembut/60 group-[.alert]:bg-turun",
      )}
    />
  </span>
);

export const StatusLabel = ({ className, ...props }: HTMLAttributes<HTMLSpanElement>) => (
  <span className={className} {...props} />
);
