import { createRequire } from "node:module";
import hardhatToolboxViemPlugin from "@nomicfoundation/hardhat-toolbox-viem";
import { configVariable, defineConfig } from "hardhat/config";

const require = createRequire(import.meta.url);

// solc 0.8.39 is taken from the npm "solc" package (WASM build) instead of being
// downloaded by Hardhat, so the build works on machines without access to
// binaries.soliditylang.org.
export default defineConfig({
  plugins: [hardhatToolboxViemPlugin],
  // Sepolia, for the testnet deploy and the price sender (scripts/send-prices.ts). Both values are read
  // from environment variables only when this network is used, so tests and the local chain need neither.
  networks: {
    sepolia: {
      type: "http",
      chainType: "l1",
      url: configVariable("SEPOLIA_RPC_URL"),
      accounts: [configVariable("SEPOLIA_PRIVATE_KEY")],
    },
  },
  solidity: {
    profiles: {
      default: {
        version: "0.8.39",
        path: require.resolve("solc/soljson.js"),
        settings: { optimizer: { enabled: true, runs: 200 } },
      },
    },
  },
});
