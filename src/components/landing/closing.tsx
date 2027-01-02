"use client";

import Link from "next/link";
import { DEMO_START_USDC } from "@/components/pool-provider";
import type { ModeName } from "@/lib/mode";
import { formatAmount, USDC_DECIMALS } from "@/lib/quote";

export function Closing({ mode }: { mode: ModeName }) {
  const demo = mode === "contoh";
  return (
    <section aria-labelledby="closing-title" className="terang bg-white">
      <div className="mx-auto flex max-w-[1240px] flex-col items-start gap-10 px-5 py-20 md:py-30 lg:flex-row lg:items-end lg:justify-between">
        <h2 id="closing-title" className="judul-raksasa max-w-[9ch]">
          {demo ? "Try the pool for free" : "Try it with test tokens"}
        </h2>
        <div className="max-w-[340px] lg:pb-3">
          <p className="teks text-tinta-lembut">
            {demo
              ? `The demo wallet starts with ${formatAmount(DEMO_START_USDC, USDC_DECIMALS, 0)} sample USDC. Nothing to sign, no real funds.`
              : "Balong runs on a test network. Connect a wallet with test USDC and swap."}
          </p>
          <Link href="/swap" className="tombol tombol-isi mt-6">
            Start a swap
          </Link>
        </div>
      </div>
    </section>
  );
}
