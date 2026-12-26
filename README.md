# Balong

One shared liquidity pool for official tokenized stocks (every issuer, for example Ondo and xStocks), swapped with USDC at Chainlink prices plus a 0.3% fee. Testnet only (Sepolia).

## Run it

```bash
npm install
npm run dev
```

With no settings at all the site opens in **demo mode ("mode contoh")**: the whole UI works on sample data and nothing touches real funds. Copy `.env.example` to `.env.local` and fill it in to use live mode. Demo mode can still be opened at `/mode?set=contoh` (and left at `/mode?set=asli`).

## Checks

```bash
npm run lint
npm test
npm run build
```

## Design

Palette, type and the source of every UI component are listed in [`docs/design.md`](docs/design.md).

## Smart contract

The pool contract lives in [`contracts/`](contracts) (Hardhat 3, Solidity 0.8.39, OpenZeppelin 5.6).

```bash
cd contracts
npm install
npm test          # contract tests on a local in-memory chain
```

`ignition/modules/BalongTestnet.ts` deploys mock USDC, NVDA/TSLA/AAPL test tokens from two issuers, mock price feeds and the pool. Deploying to Sepolia needs a funded deployer key, which is not part of this repo.
