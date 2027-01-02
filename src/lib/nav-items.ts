// The site's pages, shared by the header menu (a client component) and the footer (a server component),
// so it lives outside the "use client" file.
import { ArrowLeftRight, History, LayoutGrid, type LucideIcon } from "lucide-react";

export type NavItem = { name: string; href: string; icon: LucideIcon };

export const NAV_ITEMS: NavItem[] = [
  { name: "Overview", href: "/", icon: LayoutGrid },
  { name: "Swap", href: "/swap", icon: ArrowLeftRight },
  { name: "History", href: "/history", icon: History },
];
