import { Logo } from "@/components/logo";

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-garis">
      <div className="mx-auto flex max-w-[1120px] flex-col gap-2 px-5 py-8 text-[13px] text-tinta-lembut sm:flex-row sm:items-center sm:justify-between">
        <Logo className="text-[16px] text-tinta" />
        <p>Testnet prototype for a hackathon. Not an offer to buy or sell securities.</p>
      </div>
    </footer>
  );
}
