"use client";

// Form follows 21st.dev "Connect Wallet Modal" by Ravi Katiyar
// https://21st.dev/community/components/ravikatiyar162/connect-wallet-modal (its source needs a 21st.dev
// account, so the dialog is rebuilt here following its shape: a modal card with a title, a list of
// wallet rows with icon, name and hint, entrance animation for the list, and a short note at the
// bottom). Recolored to the Balong palette; Balong's own note replaces the terms links.
import { ChevronRight, ShieldCheck, Wallet, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef } from "react";
import { useWallet } from "@/components/wallet-provider";
import { cn } from "@/lib/utils";

function WalletIcon({ id }: { id: string }) {
  if (id === "demo") {
    return (
      <span aria-hidden="true" className="grid size-10 place-items-center rounded-[12px] bg-koi-muda text-koi-tua">
        <Wallet className="size-5" />
      </span>
    );
  }
  // A plain fox-orange mark for browser wallets (not MetaMask's logo).
  return (
    <span aria-hidden="true" className="grid size-10 place-items-center rounded-[12px] bg-[#fdecdc]">
      <svg viewBox="0 0 24 24" className="size-6">
        <path d="M4 5l6 4.5L8.6 6 4 5zm16 0l-6 4.5L15.4 6 20 5zM5 15l2.4 4 4.1-1.2V14L5 15zm14 0l-2.4 4-4.1-1.2V14L19 15z" fill="#e2761b" />
        <path d="M8 10.5l1.2 3.3h5.6l1.2-3.3L12 12.2l-4-1.7z" fill="#f6851b" />
      </svg>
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
          className="fixed inset-0 z-50 grid place-items-end bg-dalam/50 p-3 backdrop-blur-[2px] sm:place-items-center"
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
            className="w-full max-w-[400px] rounded-[24px] border border-garis bg-permukaan p-5 shadow-[0_24px_60px_-20px_rgb(14_43_39/0.45)]"
            initial={{ y: 24, opacity: 0, scale: 0.98 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 16, opacity: 0 }}
            transition={{ type: "spring", stiffness: 380, damping: 32 }}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="connect-title" className="text-[19px] font-semibold">
                  Connect a wallet
                </h2>
                <p className="mt-1 text-[13px] text-tinta-lembut">
                  {wallet.kind === "demo" ? "Demo mode: the sample wallet holds made-up test funds." : `Balong works on ${wallet.chainName}.`}
                </p>
              </div>
              <button
                type="button"
                onClick={wallet.closePicker}
                aria-label="Close"
                className="grid size-8 cursor-pointer place-items-center rounded-full text-tinta-lembut hover:bg-kabut"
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
                      "group flex w-full items-center gap-3 rounded-[16px] border border-garis p-3 text-left transition",
                      o.available
                        ? "cursor-pointer hover:-translate-y-0.5 hover:border-lumut/60 hover:bg-riak/40"
                        : "cursor-not-allowed opacity-60",
                    )}
                  >
                    <WalletIcon id={o.id} />
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium">{o.name}</span>
                      <span className="block text-[13px] text-tinta-lembut">{connecting && o.available ? "Connecting…" : o.detail}</span>
                    </span>
                    {o.available && <ChevronRight aria-hidden="true" className="size-4 text-tinta-lembut transition group-hover:translate-x-0.5" />}
                  </button>
                </motion.li>
              ))}
            </ul>

            {wallet.error && (
              <p role="alert" className="mt-3 rounded-[12px] bg-turun/10 px-3 py-2 text-[13px] text-turun">
                {wallet.error}
              </p>
            )}
            {wallet.kind === "live" && !wallet.options.some((o) => o.available) && (
              <p className="mt-3 text-[13px] text-tinta-lembut">
                Install a browser wallet such as MetaMask, then reload this page. Or open demo mode to try Balong without one.
              </p>
            )}

            <p className="mt-5 flex gap-2 border-t border-garis pt-4 text-[12px] text-tinta-lembut">
              <ShieldCheck aria-hidden="true" className="size-4 shrink-0 text-lumut" />
              Your wallet signs every transaction itself. Balong never sees or stores your private key, and asks before
              moving any token.
            </p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
