import { LIVE_ENV_KEYS, type LiveEnvKey } from "@/lib/env";

export const MODE_COOKIE = "balong_mode";
export type ModeName = "asli" | "contoh";

export type Mode = {
  name: ModeName;
  /** Keys the real mode still needs; empty when everything is set. */
  missing: LiveEnvKey[];
  /** True when the visitor picked demo mode although the keys exist. */
  forced: boolean;
};

/**
 * Real mode only when every key is set and the visitor did not pick demo mode.
 * A missing key never breaks the page: it simply switches to demo mode.
 */
export function resolveMode(
  env: Partial<Record<LiveEnvKey, string | undefined>>,
  cookieValue?: string,
): Mode {
  const missing = LIVE_ENV_KEYS.filter((key) => !env[key] || env[key]!.trim() === "");
  if (missing.length > 0) return { name: "contoh", missing, forced: false };
  if (cookieValue === "contoh") return { name: "contoh", missing, forced: true };
  return { name: "asli", missing, forced: false };
}
