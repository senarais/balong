"use client";

// Header wallet button (feature 7). Not connected: a "Connect wallet" button that opens the
// connect dialog. Connected: an account chip with a small menu (copy address, switch network,
// disconnect). The chip and its menu follow the form of GizmoLab UI "Chain Selector"
// (https://ui.gizmolab.io/components/chain-selector), like the chain chip next to it; its license
// is unclear, so only the shape is followed and the code is our own.
import { Check, ChevronDown, Copy, LogOut, Repeat } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useWallet } from "@/components/wallet-provider";
import { shortAddress } from "@/lib/wallet";
import { cn } from "@/lib/utils";

/** A small colored dot made from the address, so two accounts look different at a glance. */
function AddressDot({ address }: { address: string }) {
  const hue = parseInt(address.slice(2, 8), 16) % 360;
  return (
    <span
      aria-hidden="true"
      className="size-6 shrink-0 rounded-full"
      style={{ background: `conic-gradient(from ${hue}deg, hsl(${hue} 55% 42%), hsl(${(hue + 120) % 360} 60% 70%), hsl(${hue} 55% 42%))` }}
    />
  );
}

export function WalletButton() {
  const wallet = useWallet();
  const [menu, setMenu] = useState(false);
  const [copied, setCopied] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menu) return;
    const onDown = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setMenu(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenu(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [menu]);

  if (!wallet) return null;

  if (wallet.status !== "connected" || !wallet.address) {
    return (
      <button
        type="button"
        onClick={wallet.openPicker}
        disabled={wallet.status === "connecting"}
        className="h-9 cursor-pointer rounded-full bg-lumut px-4 text-[14px] font-semibold text-white transition hover:bg-lumut-tua disabled:cursor-wait disabled:opacity-70"
      >
        {wallet.status === "connecting" ? "Connecting…" : "Connect wallet"}
      </button>
    );
  }

  const address = wallet.address;
  return (
    <div ref={box} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={menu}
        aria-label={`Wallet ${shortAddress(address)}${wallet.wrongChain ? ", wrong network" : ""}`}
        onClick={() => setMenu((m) => !m)}
        className={cn(
          "inline-flex h-9 cursor-pointer items-center gap-2 rounded-full border pr-2.5 pl-1.5 text-[13px] font-medium transition",
          wallet.wrongChain ? "border-koi bg-koi-muda text-koi-tua" : "border-garis bg-permukaan hover:border-lumut/60",
        )}
      >
        <AddressDot address={address} />
        <span className="angka">{wallet.wrongChain ? "Wrong network" : shortAddress(address)}</span>
        <ChevronDown aria-hidden="true" className={cn("size-3.5 transition", menu && "rotate-180")} />
      </button>
      {menu && (
        <div
          role="menu"
          aria-label="Wallet"
          className="absolute right-0 z-40 mt-2 w-[260px] rounded-[16px] border border-garis bg-permukaan p-2 shadow-[0_16px_40px_-16px_rgb(14_43_39/0.35)]"
        >
          <div className="px-2 pt-1 pb-2">
            <p className="text-[12px] text-tinta-lembut">
              {wallet.walletName ?? "Wallet"} on {wallet.chainName}
            </p>
            <p className="angka text-[13px] font-medium break-all">{address}</p>
            {wallet.kind === "demo" && <p className="mt-1 text-[12px] text-koi-tua">Made-up address, demo mode only</p>}
          </div>
          {wallet.wrongChain && (
            <MenuItem
              onClick={() => {
                void wallet.switchChain();
                setMenu(false);
              }}
              icon={<Repeat className="size-4" />}
            >
              Switch to {wallet.chainName}
            </MenuItem>
          )}
          <MenuItem
            onClick={() => {
              void navigator.clipboard?.writeText(address).then(() => {
                setCopied(true);
                window.setTimeout(() => setCopied(false), 1500);
              });
            }}
            icon={copied ? <Check className="size-4 text-lumut" /> : <Copy className="size-4" />}
          >
            {copied ? "Copied" : "Copy address"}
          </MenuItem>
          <MenuItem
            onClick={() => {
              wallet.disconnect();
              setMenu(false);
            }}
            icon={<LogOut className="size-4" />}
          >
            Disconnect
          </MenuItem>
        </div>
      )}
    </div>
  );
}

function MenuItem({ onClick, icon, children }: { onClick: () => void; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      className="flex w-full cursor-pointer items-center gap-2.5 rounded-[10px] px-2 py-2 text-left text-[14px] hover:bg-kabut"
    >
      <span className="text-tinta-lembut">{icon}</span>
      {children}
    </button>
  );
}
