"use client";

// Feature 8: moving between the overview and the swap page (feature 9 adds the history page).
// Form follows 21st.dev "Tubelight Navbar" by Ayushmaan Singh (MIT)
// https://21st.dev/@ayushmxxn/components/tubelight-navbar (source: serenity-ui.com). Its code needs a
// 21st.dev account, so it is rebuilt from the demo: a pill of links, the current one on a soft
// background that slides between links, with a small lit bar on top. Text on wide screens, a
// floating pill with icons and text at the bottom of the screen on phones.
import { ArrowLeftRight, History, LayoutGrid, type LucideIcon } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

type NavItem = { name: string; href: string; icon: LucideIcon };

export const NAV_ITEMS: NavItem[] = [
  { name: "Overview", href: "/", icon: LayoutGrid },
  { name: "Swap", href: "/swap", icon: ArrowLeftRight },
  { name: "History", href: "/history", icon: History },
];

function isCurrent(pathname: string, href: string): boolean {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

export function SiteNav({ placement }: { placement: "header" | "bottom" }) {
  const pathname = usePathname() ?? "/";
  const reduce = useReducedMotion();
  const bottom = placement === "bottom";
  return (
    <nav
      aria-label={bottom ? "Pages (bottom)" : "Pages"}
      className={cn(
        bottom
          ? "fixed inset-x-0 bottom-4 z-30 mx-auto w-fit sm:hidden"
          : "hidden sm:block",
      )}
    >
      <ul
        className={cn(
          "flex items-center gap-1 rounded-full border border-garis bg-permukaan/90 p-1 backdrop-blur",
          bottom && "shadow-[0_12px_32px_-12px_rgb(14_43_39/0.35)]",
        )}
      >
        {NAV_ITEMS.map((item) => {
          const current = isCurrent(pathname, item.href);
          const Icon = item.icon;
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={current ? "page" : undefined}
                className={cn(
                  "relative flex h-9 items-center gap-2 rounded-full px-4 text-[14px] font-medium transition-colors",
                  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lumut",
                  current ? "text-lumut-tua" : "text-tinta-lembut hover:text-tinta",
                  bottom && "h-11 px-4",
                )}
              >
                {current && (
                  <motion.span
                    layoutId={`nav-lamp-${placement}`}
                    transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 380, damping: 32 }}
                    className="absolute inset-0 rounded-full bg-riak"
                    aria-hidden="true"
                  >
                    <span className="absolute -top-1 left-1/2 h-1 w-7 -translate-x-1/2 rounded-full bg-koi">
                      <span className="absolute -top-1.5 -left-1.5 h-4 w-10 rounded-full bg-koi/25 blur-md" />
                    </span>
                  </motion.span>
                )}
                {bottom && <Icon className="relative z-10 size-4" aria-hidden="true" />}
                <span className="relative z-10">{item.name}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
