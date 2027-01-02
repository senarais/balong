// Feature 7: wagmi set up for the one chain in the site's settings. Only the browser's own wallet
// (MetaMask or any wallet that injects itself) is offered, because WalletConnect needs a project
// key that doesn't exist yet. The wallet's private key never reaches the site.
import { createConfig, http, injected } from "wagmi";
import { chainFor } from "@/lib/wallet";
import type { LiveSettings } from "@/lib/read-pool";

export function makeWagmiConfig(settings: LiveSettings) {
  const chain = chainFor(settings.chainId, settings.rpcUrl);
  return createConfig({
    chains: [chain],
    connectors: [injected({ shimDisconnect: true })],
    transports: { [chain.id]: http(settings.rpcUrl) },
    ssr: true,
  });
}
