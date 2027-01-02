"use client";

// Form follows 21st.dev "Connect Wallet Modal" by Ravi Katiyar
// https://21st.dev/community/components/ravikatiyar162/connect-wallet-modal (its source needs a 21st.dev
// account, so the dialog is rebuilt here following its shape: a modal card with a title, a list of
// wallet rows with icon, name and hint, entrance animation for the list, and a short note at the
// bottom). Balong's own note replaces the terms links. Look: design-md/revolut/DESIGN.md (awesome-design-md,
// MIT): a flat white card with no shadow, bold tight title, wallet rows as pills with the real logo.
// Picture looked at (nothing copied): the "Connect a wallet" window of app.uniswap.org.
import { ChevronRight, ShieldCheck, Wallet, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef } from "react";
import { useWallet } from "@/components/wallet-provider";
import { cn } from "@/lib/utils";

function WalletIcon({ id, name }: { id: string; name: string }) {
  if (id === "demo" || !/metamask/i.test(name)) {
    return (
      <span
        aria-hidden="true"
        className={cn(
          "grid size-11 place-items-center rounded-full",
          id === "demo" ? "bg-ink text-white" : "bg-white text-ink ring-1 ring-line",
        )}
      >
        <Wallet className="size-5" />
      </span>
    );
  }
  // MetaMask's own fox (public/logos/SOURCES.md), only when the option names MetaMask; any other
  // browser wallet keeps the plain wallet mark above so it never looks like MetaMask.
  return (
    <span aria-hidden="true" className="grid size-11 place-items-center rounded-full bg-white ring-1 ring-line">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/logos/wallets/metamask-fox.svg" alt="" width={26} height={26} className="size-6.5" />
    </span>
  );
}

export function ConnectWalletModal() {
  const wallet = useWallet();
  const panel = useRef<HTMLDivElement>(null);
  const open = Boolean(wallet?.pickerOpen);
  const close = wallet?.closePicker;

  useEffect(() => {
    if (!open) return;
    const before = document.activeElement as HTMLElement | null;
    panel.current?.querySelector<HTMLButtonElement>("button:not([disabled])")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close?.();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      before?.focus?.();
    };
  }, [open, close]);

  if (!wallet) return null;
  const connecting = wallet.status === "connecting";

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="backdrop"
          className="fixed inset-0 z-50 grid place-items-end bg-black/60 p-3 sm:place-items-center"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) wallet.closePicker();
          }}
        >
          <motion.div
            ref={panel}
            role="dialog"
            aria-modal="true"
            aria-labelledby="connect-title"
            className="light w-full max-w-[420px] rounded-[28px] bg-white p-6 text-ink"
            initial={{ y: 24, opacity: 0, scale: 0.98 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 16, opacity: 0 }}
            transition={{ type: "spring", stiffness: 380, damping: 32 }}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="connect-title" className="text-[26px] leading-tight font-semibold tracking-[-0.02em]">
                  Connect a wallet
                </h2>
                <p className="mt-2 text-[14px] text-ink-soft">
                  {wallet.kind === "demo" ? "Demo mode: the sample wallet holds made-up test funds." : `Balong works on ${wallet.chainName}.`}
                </p>
              </div>
              <button
                type="button"
                onClick={wallet.closePicker}
                aria-label="Close"
                className="grid size-10 cursor-pointer place-items-center rounded-full bg-mist text-ink hover:bg-line"
              >
                <X className="size-4" />
              </button>
            </div>

            <ul className="mt-5 space-y-2" aria-label="Wallets">
              {wallet.options.map((o, i) => (
                <motion.li key={o.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 * (i + 1) }}>
                  <button
                    type="button"
                    disabled={!o.available || connecting}
                    onClick={() => void wallet.connect(o.id)}
                    className={cn(
                      "group flex w-full items-center gap-3 rounded-full bg-mist p-2 pr-5 text-left transition",
                      o.available
                        ? "cursor-pointer hover:bg-line"
                        : "cursor-not-allowed opacity-60",
                    )}
                  >
                    <WalletIcon id={o.id} name={o.name} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[16px] font-medium">{o.name}</span>
                      <span className="block text-[13px] text-ink-soft">{connecting && o.available ? "Connecting…" : o.detail}</span>
                    </span>
                    {o.available && <ChevronRight aria-hidden="true" className="size-4 text-ink-soft transition group-hover:translate-x-0.5" />}
                  </button>
                </motion.li>
              ))}
            </ul>

            {wallet.error && (
              <p role="alert" className="mt-3 rounded-[16px] bg-loss/10 px-4 py-2.5 text-[13px] text-loss">
                {wallet.error}
              </p>
            )}
            {wallet.kind === "live" && !wallet.options.some((o) => o.available) && (
              <p className="mt-3 text-[13px] text-ink-soft">
                Install a browser wallet such as MetaMask, then reload this page. Or open demo mode to try Balong without one.
              </p>
            )}

            <p className="mt-5 flex gap-2 border-t border-line pt-4 text-[12px] text-ink-soft">
              <ShieldCheck aria-hidden="true" className="size-4 shrink-0 text-ink" />
              Your wallet signs every transaction itself. Balong never sees or stores your private key, and asks before
              moving any token.
            </p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
