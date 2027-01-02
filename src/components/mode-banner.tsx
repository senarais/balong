// Form follows Kibo UI "Banner" (MIT) https://www.kibo-ui.com/components/banner
import type { Mode } from "@/lib/mode";

// The switch is a small form posted to /mode: a link would be prefetched by the router,
// and a full page load lets the layout read the new cookie.
function ModeSwitch({ to, label, className }: { to: "contoh" | "asli"; label: string; className: string }) {
  return (
    <form method="post" action="/mode" className="contents">
      <input type="hidden" name="set" value={to} />
      <button type="submit" className={className}>
        {label}
      </button>
    </form>
  );
}

export function ModeBanner({ mode }: { mode: Mode }) {
  if (mode.name === "asli") {
    return (
      <div className="border-b border-garis bg-permukaan">
        <div className="mx-auto flex max-w-[1120px] items-center justify-end px-5 py-1.5 text-[13px] text-tinta-lembut">
          <ModeSwitch to="contoh" label="Open demo mode" className="cursor-pointer underline-offset-2 hover:underline" />
        </div>
      </div>
    );
  }
  return (
    <div role="status" className="border-b border-koi/40 bg-koi-muda text-koi-tua">
      <div className="mx-auto flex max-w-[1120px] flex-wrap items-center gap-x-3 gap-y-1 px-5 py-2 text-[13px]">
        <span className="rounded-full bg-koi px-2 py-0.5 font-semibold text-dalam">Mode contoh</span>
        <span>Demo mode: sample data and simulated transactions. Nothing here touches real funds.</span>
        {mode.forced ? (
          <ModeSwitch to="asli" label="Back to live mode" className="ml-auto cursor-pointer font-medium underline underline-offset-2" />
        ) : (
          <span className="ml-auto opacity-80">Live mode turns on once the {mode.missing.length} settings are filled in.</span>
        )}
      </div>
    </div>
  );
}
