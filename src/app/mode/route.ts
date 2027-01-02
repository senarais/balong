import { NextResponse, type NextRequest } from "next/server";
import { MODE_COOKIE } from "@/lib/mode";

function switchMode(request: NextRequest, set: string | null, next: string | null, status: 303 | 307) {
  const path = next ?? "/";
  const target = path.startsWith("/") && !path.startsWith("//") ? path : "/";
  const response = NextResponse.redirect(new URL(target, request.url), status);

  // The router prefetches links in the background. A prefetch must never switch the mode,
  // only a real visit by the user may.
  const isPrefetch =
    request.headers.has("next-router-prefetch") || request.headers.has("next-router-segment-prefetch");
  if (isPrefetch) return response;

  if (set === "contoh") {
    response.cookies.set(MODE_COOKIE, "contoh", { path: "/", sameSite: "lax", maxAge: 60 * 60 * 24 * 30 });
  } else if (set === "asli") {
    response.cookies.delete(MODE_COOKIE);
  }
  return response;
}

// Open by address: /mode?set=contoh opens the demo even when keys exist, /mode?set=asli goes back.
export function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  return switchMode(request, params.get("set"), params.get("next"), 307);
}

// The banner buttons post a form, which the router never prefetches.
export async function POST(request: NextRequest) {
  const form = await request.formData();
  const value = (key: string) => {
    const v = form.get(key);
    return typeof v === "string" ? v : null;
  };
  return switchMode(request, value("set"), value("next"), 303);
}
