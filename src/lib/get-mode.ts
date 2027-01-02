import { cookies } from "next/headers";
import { readLiveEnv } from "@/lib/env";
import { MODE_COOKIE, resolveMode, type Mode } from "@/lib/mode";

export async function getMode(): Promise<Mode> {
  const store = await cookies();
  return resolveMode(readLiveEnv(), store.get(MODE_COOKIE)?.value);
}
