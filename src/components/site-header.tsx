import Link from "next/link";
import { ChainChip } from "@/components/chain-chip";
import { Logo } from "@/components/logo";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-garis bg-kabut/90 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-[1120px] items-center gap-6 px-5">
        <Link href="/" aria-label="Balong home">
          <Logo />
        </Link>
        <div className="ml-auto flex items-center gap-3">
          <ChainChip name="Sepolia" />
        </div>
      </div>
    </header>
  );
}
