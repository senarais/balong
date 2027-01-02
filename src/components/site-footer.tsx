import { Logo } from "@/components/logo";

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-line">
      <div className="mx-auto flex max-w-[1120px] flex-col gap-2 px-5 pt-8 pb-24 text-[13px] sm:pb-8 text-ink-soft sm:flex-row sm:items-center sm:justify-between">
        <Logo className="text-[16px] text-ink" />
        <p>Testnet prototype for a hackathon. Not an offer to buy or sell securities.</p>
      </div>
    </footer>
  );
}
