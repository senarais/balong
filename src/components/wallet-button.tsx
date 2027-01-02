"use client";

// Header wallet button (feature 7). Not connected: a "Connect wallet" button that opens the
// connect dialog. Connected: an account chip with a small menu (copy address, switch network,
// disconnect). The chip and its menu follow the form of GizmoLab UI "Chain Selector"
// (https://ui.gizmolab.io/components/chain-selector), like the chain chip next to it; its license
// is unclear, so only the shape is followed and the code is our own. Look: design-md/revolut/DESIGN.md
// (awesome-design-md, MIT): pill buttons, a flat menu with a thin border and no shadow.
import { Check, ChevronDown, Copy, LogOut, Repeat } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useWallet } from "@/components/wallet-provider";
import { shortAddress } from "@/lib/wallet";
import { cn } from "@/lib/utils";

/** A small flat dot in a colour made from the address, so two accounts look different at a glance. */
function AddressDot({ address }: { address: string }) {
  const hue = parseInt(address.slice(2, 8), 16) % 360;
  return (
    <span aria-hidden="true" className="grid size-6 shrink-0 place-items-center rounded-full" style={{ background: `hsl(${hue} 62% 52%)` }}>
      <span className="size-2 rounded-full bg-white" />
    </span>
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
        className="h-10 cursor-pointer rounded-full bg-moss px-[18px] text-[14px] font-semibold text-white transition hover:bg-moss-dark disabled:cursor-wait disabled:opacity-70"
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
          "inline-flex h-10 cursor-pointer items-center gap-2 rounded-full border pr-3 pl-2 text-[14px] font-medium transition",
          wallet.wrongChain ? "border-koi bg-koi-light text-koi-dark" : "border-line hover:border-ink",
        )}
      >
        <AddressDot address={address} />
        <span className="figure">{wallet.wrongChain ? "Wrong network" : shortAddress(address)}</span>
        <ChevronDown aria-hidden="true" className={cn("size-3.5 transition", menu && "rotate-180")} />
      </button>
      {menu && (
        <div
          role="menu"
          aria-label="Wallet"
          className="light absolute right-0 z-40 mt-2 w-[280px] rounded-[20px] border border-line bg-surface p-2 text-ink"
        >
          <div className="px-2 pt-1 pb-2">
            <p className="text-[12px] text-ink-soft">
              {wallet.walletName ?? "Wallet"} on {wallet.chainName}
            </p>
            <p className="figure text-[13px] font-medium break-all">{address}</p>
            {wallet.kind === "demo" && <p className="mt-1 text-[12px] text-koi-dark">Made-up address, demo mode only</p>}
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
            icon={copied ? <Check className="size-4 text-moss" /> : <Copy className="size-4" />}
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
      className="flex w-full cursor-pointer items-center gap-2.5 rounded-full px-3 py-2.5 text-left text-[15px] hover:bg-mist"
    >
      <span className="text-ink-soft">{icon}</span>
      {children}
    </button>
  );
}
