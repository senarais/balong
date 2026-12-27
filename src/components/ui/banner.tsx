// Source: Kibo UI "Banner" (MIT) https://www.kibo-ui.com/components/banner
// Copied from github.com/haydenbleasel/kibo (packages/banner). Changes: always shown (no close
// button, so no Radix state or shadcn Button), inset by default, and two tones in the Balong palette.
import type { LucideIcon } from "lucide-react";
import type { HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

export type BannerProps = HTMLAttributes<HTMLDivElement> & { tone?: "info" | "warn" };

export const Banner = ({ className, tone = "info", ...props }: BannerProps) => (
  <div
    className={cn(
      "flex w-full items-center gap-3 rounded-[14px] px-3 py-2 text-[13px]",
      tone === "info" && "bg-riak/60 text-lumut-tua",
      tone === "warn" && "bg-koi-muda text-koi-tua",
      className,
    )}
    {...props}
  />
);

export type BannerIconProps = HTMLAttributes<HTMLDivElement> & { icon: LucideIcon };

export const BannerIcon = ({ icon: Icon, className, ...props }: BannerIconProps) => (
  <div aria-hidden="true" className={cn("shrink-0 rounded-full bg-permukaan/70 p-1 shadow-sm", className)} {...props}>
    <Icon size={14} />
  </div>
);

export const BannerTitle = ({ className, ...props }: HTMLAttributes<HTMLParagraphElement>) => (
  <p className={cn("flex-1", className)} {...props} />
);
