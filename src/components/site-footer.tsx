import Link from "next/link";
import { Logo } from "@/components/logo";
import { NAV_ITEMS } from "@/lib/nav-items";

// Follows design-md/revolut/DESIGN.md (awesome-design-md, MIT): a plain block in the page's own colour with the logo, plain text
// links and the fine print, split by thin lines. Picture looked at (nothing copied): the footer of
// app.uniswap.org (a short row of links over small print).
export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-line bg-mist">
      <div className="mx-auto max-w-[1120px] px-5 pt-12 pb-28 sm:pb-12">
        <div className="flex flex-col gap-8 sm:flex-row sm:items-start sm:justify-between">
          <Logo className="text-[22px] text-ink" />
          <nav aria-label="Footer">
            <ul className="flex flex-wrap gap-x-8 gap-y-3 text-[15px]">
              {NAV_ITEMS.map((item) => (
                <li key={item.href}>
                  <Link href={item.href} className="text-ink-soft hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink">
                    {item.name}
                  </Link>
                </li>
              ))}
              <li>
                <a
                  href="https://github.com/senarais/balong"
                  className="text-ink-soft hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink"
                >
                  Source code
                </a>
              </li>
            </ul>
          </nav>
        </div>
        <div className="mt-10 flex flex-col gap-2 border-t border-line pt-6 text-[13px] text-ink-soft sm:flex-row sm:justify-between">
          <p>Testnet prototype for a hackathon. Not an offer to buy or sell securities.</p>
          <p>Token, wallet and network logos belong to their owners and only name them.</p>
        </div>
      </div>
    </footer>
  );
}
