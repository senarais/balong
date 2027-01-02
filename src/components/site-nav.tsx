"use client";

// Feature 8: moving between the overview, the swap page and the history page.
// Look: design-md/revolut/DESIGN.md (awesome-design-md, MIT): plain text links, the current page on a
// filled pill that slides between links, no glow, no shadow. Text on wide screens, a pill with icons
// and text at the bottom of the screen on phones. (The sliding pill first came from 21st.dev
// "Tubelight Navbar" by Ayushmaan Singh, MIT; its lit bar is gone.)
import { motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { NAV_ITEMS } from "@/lib/nav-items";
import { cn } from "@/lib/utils";

export { NAV_ITEMS } from "@/lib/nav-items";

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
          "flex items-center gap-1",
          bottom && "rounded-full border border-line bg-surface p-1",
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
                  "relative flex h-10 items-center gap-2 rounded-full px-4 text-[15px] font-medium transition-colors",
                  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink",
                  current ? "text-mist" : "text-ink-soft hover:text-ink",
                  bottom && "h-11 px-4",
                )}
              >
                {current && (
                  <motion.span
                    layoutId={`nav-lamp-${placement}`}
                    transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 380, damping: 32 }}
                    className="absolute inset-0 rounded-full bg-ink"
                    aria-hidden="true"
                  />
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
