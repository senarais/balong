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

Every stock token trades against one shared USDC reserve, so USDC paid in for one stock can pay out a seller of another. `poolSnapshot()` returns that reserve, the fees earned and every listed token's reserve and value in one call; the page reads it for the "Pool right now" card. It never reverts on a stale or broken price feed: that token just shows "no price" and is left out of the total.

`ignition/modules/BalongTestnet.ts` deploys mock USDC, NVDA/TSLA/AAPL test tokens from two issuers, mock price feeds and the pool, then funds the pool with 250,000 test USDC and some test shares of each token. Deploying to Sepolia needs a funded deployer key, which is not part of this repo.

To try live mode against a local chain: run `npx hardhat node`, then `npx hardhat ignition deploy ignition/modules/BalongTestnet.ts --network localhost`, and build the site with `NEXT_PUBLIC_CHAIN_ID=31337`, `NEXT_PUBLIC_RPC_URL=http://127.0.0.1:8545` and the deployed pool and USDC addresses.

## Official stock list (Supabase)

The pool only offers a token when the official list confirms it at the same contract address. The list lives in Supabase, in its own schema `balong` (Balong and Stampudu share one Supabase project), table `stocks`; see [`supabase/migrations/20261227000000_balong_registry.sql`](supabase/migrations/20261227000000_balong_registry.sql). Row level security lets the site only read it.

To turn it on:

1. Run the migration in the Supabase SQL editor (or `supabase db push`).
2. Add `balong` to the exposed schemas in the project's API settings, so the REST API can serve it.
3. Add one row per token after deploying to Sepolia, with the address from the deploy and the page where the issuer confirms the token:

```sql
insert into balong.stocks (chain_id, token_address, symbol, ticker, company, issuer, status, source_url, source_label, checked_on)
values (11155111, '0x…', 'NVDAon', 'NVDA', 'NVIDIA', 'Ondo', 'verified',
        'https://docs.ondo.finance/ondo-global-markets/overview', 'Ondo Global Markets docs', current_date);
```

4. Fill `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` (the public anon key, never the service role key).

How the list and the pool are matched: a confirmed token at the pool's address is **Tradable**; a pool token the list doesn't name is **Not on the list**, and one with a confirmed token's name at another address is a **Look-alike**. Both are hidden from the swap card. If the list can't be read in live mode, nothing is offered for swapping. Without the two Supabase settings, the section shows the sample list and says so.
