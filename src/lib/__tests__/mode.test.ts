import { describe, expect, it } from "vitest";
import { LIVE_ENV_KEYS } from "@/lib/env";
import { resolveMode } from "@/lib/mode";

const full = Object.fromEntries(LIVE_ENV_KEYS.map((k) => [k, "x"]));

describe("resolveMode", () => {
  it("uses demo mode when every key is empty", () => {
    const mode = resolveMode({});
    expect(mode.name).toBe("contoh");
    expect(mode.missing).toEqual([...LIVE_ENV_KEYS]);
    expect(mode.forced).toBe(false);
  });

  it("uses demo mode when one key is blank", () => {
    const mode = resolveMode({ ...full, NEXT_PUBLIC_RPC_URL: "  " });
    expect(mode.name).toBe("contoh");
    expect(mode.missing).toEqual(["NEXT_PUBLIC_RPC_URL"]);
  });

  it("uses live mode when every key is set", () => {
    expect(resolveMode(full)).toEqual({ name: "asli", missing: [], forced: false });
  });

  it("lets the visitor open demo mode even when keys exist", () => {
    expect(resolveMode(full, "contoh")).toEqual({ name: "contoh", missing: [], forced: true });
  });

  it("ignores unknown cookie values", () => {
    expect(resolveMode(full, "anything").name).toBe("asli");
  });
});
