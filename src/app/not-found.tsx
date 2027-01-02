import "./landing.css";
import Link from "next/link";

// Same look as the other pages (design-md/revolut/DESIGN.md): a black band, giant tight heading, pill buttons.
export default function NotFound() {
  return (
    <div data-landing>
      <section aria-label="Page not found" className="bg-black text-white">
        <div className="mx-auto max-w-[1120px] px-5 pt-24 pb-28">
          <p className="text-[15px] text-ink-soft">Error 404</p>
          <h1 className="heading-large mt-3">This page isn&apos;t here</h1>
          <p className="copy mt-5 max-w-[520px] text-ink-soft">
            The link may be old or mistyped. Every stock and every trade is one step away from the pages below.
          </p>
          <div className="mt-10 flex flex-wrap gap-3">
            <Link href="/" className="btn btn-solid">
              Go to the overview
            </Link>
            <Link href="/swap" className="btn btn-outline">
              Open swap
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
