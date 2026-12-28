import { afterEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/history/sync/route";

afterEach(() => vi.unstubAllEnvs());

describe("POST /api/history/sync", () => {
  it("does nothing without settings and names what is missing", async () => {
    for (const key of [
      "NEXT_PUBLIC_CHAIN_ID",
      "NEXT_PUBLIC_RPC_URL",
      "NEXT_PUBLIC_POOL_ADDRESS",
      "NEXT_PUBLIC_USDC_ADDRESS",
      "NEXT_PUBLIC_SUPABASE_URL",
      "NEXT_PUBLIC_SUPABASE_ANON_KEY",
      "SUPABASE_SERVICE_ROLE_KEY",
    ]) {
      vi.stubEnv(key, "");
    }
    const res = await POST();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe("skipped");
    expect(body.missing).toContain("SUPABASE_SERVICE_ROLE_KEY");
    expect(body.missing).toContain("NEXT_PUBLIC_POOL_ADDRESS");
  });

  it("only needs the service key once the rest is set, and never echoes it", async () => {
    vi.stubEnv("NEXT_PUBLIC_CHAIN_ID", "31337");
    vi.stubEnv("NEXT_PUBLIC_RPC_URL", "http://127.0.0.1:1");
    vi.stubEnv("NEXT_PUBLIC_POOL_ADDRESS", "0x610178dA211FEF7D417bC0e6FeD39F05609AD788");
    vi.stubEnv("NEXT_PUBLIC_USDC_ADDRESS", "0x8A791620dd6260079BF849Dc5567aDC3F2FdC318");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    const body = await (await POST()).json();
    expect(body).toEqual({ status: "skipped", missing: ["SUPABASE_SERVICE_ROLE_KEY"] });
  });
});
