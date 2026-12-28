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

`ignition/modules/BalongTestnet.ts` deploys mock USDC, NVDA/TSLA/AAPL test tokens from two issuers, mock price feeds and the pool, then adds 250,000 test USDC and some test shares of each token to the pool through `addLiquidity`, like any provider. Deploying to Sepolia needs a funded deployer key, which is not part of this repo.

To try live mode against a local chain: run `npx hardhat node`, then `npx hardhat ignition deploy ignition/modules/BalongTestnet.ts --network localhost`, and build the site with `NEXT_PUBLIC_CHAIN_ID=31337`, `NEXT_PUBLIC_RPC_URL=http://127.0.0.1:8545` and the deployed pool and USDC addresses.

## Many issuers for one stock

One stock can be tokenized by several issuers (NVIDIA: Ondo's NVDAon and xStocks' NVDAx). Every
issuer's token of a stock is listed on that stock's one Chainlink feed, so the feed ties them
together:

- `BalongPool.issuerTokensOf(token)` returns every issuer token of the same stock, and
  `poolSnapshot()` now includes each token's `feed`.
- A token that was unlisted can be listed again only on the feed it had before (`FeedChanged`), so
  an issuer's token can't drift to another stock's price.
- The swap card picks the stock first, then the issuer, and shows how much of each issuer's token the
  pool holds.
- "Every issuer, side by side" groups the pool by feed, shows each issuer's share of the stock, and
  warns about a confirmed issuer the pool doesn't hold yet, a look-alike, or one stock on two feeds.

## Latest stock prices

Every stock has one price feed (Chainlink's `AggregatorV3Interface`, or a mock with the same
functions on testnets). The page shows each feed's latest price, the last rounds as a small chart,
how old the price is, and how long until the pool would stop swapping on it (`maxPriceAge`).

- `poolSnapshot()` now also returns each feed's raw round, answer and update time, even when the
  price is too old, so the page can show *why* swaps stopped. A feed that reverts reads as zeros.
- Live mode reads the pool again every 30 seconds while the tab is open, plus the feed's
  `description()` and up to 12 earlier rounds (`getRoundData`). Ages are counted on the chain's
  clock (latest block), like the pool does. A failed re-read keeps the last numbers and says so.
- The swap card prices from the same feed and stops with "price too old, swaps paused" when the
  pool would refuse.
- Demo mode moves the sample feeds a little every 10 seconds. "Try an old price" makes one feed
  too old so you can see the swap stop. `?prices=paused` keeps the sample prices still.

On Sepolia the mock feeds only change when someone calls `setAnswer`, so after 7 days their
prices count as too old and swaps stop. The price sender below keeps them fresh.

## Security check

`docs/keamanan-kontrak.md` lists what the contract check found (Indonesian): two fixes with tests in
`contracts/test/Keamanan.ts`, what was checked and is fine, and what is still open.

## Price sender (Sepolia)

`contracts/scripts/kirim-harga.ts` sends the latest stock prices to the pool's mock feeds. It reads
the feeds from the pool itself (`listedStocks`, then each stock's feed, once per stock), takes the
ticker from the feed's description ("NVDA / USD (mock)") and calls `setAnswer`.

```bash
cd contracts
npx hardhat run scripts/kirim-harga.ts --network sepolia            # needs the keys below
HARGA_TETAP="NVDA=182.4,TSLA=431.1" npx hardhat run scripts/kirim-harga.ts --network localhost
DRY_RUN=1 npx hardhat run scripts/kirim-harga.ts --network sepolia  # only shows what it would send
```

- Prices come from Finnhub when `FINNHUB_API_KEY` is set (then Yahoo if Finnhub fails), otherwise
  from Yahoo Finance's public chart page, or from `HARGA_TETAP` when given.
- When the source fails, or a price moves more than 25% from the current one (`MAX_STEP_PERSEN`), it
  sends the current price again instead, so the feed stays fresh and swaps keep working. The run then
  ends red so someone looks at the source.
- A key that doesn't own a feed changes nothing there; only the deployer owns the mock feeds.
- `.github/workflows/kirim-harga.yml` runs it every 6 hours and by hand (with optional fixed prices or
  a dry run). It needs the repository secrets `SEPOLIA_RPC_URL`, `SEPOLIA_PRIVATE_KEY` (the deployer's
  key, with Sepolia test ETH for gas) and `BALONG_POOL_ADDRESS`; `FINNHUB_API_KEY` is optional. While
  the first two are empty, the run only says so and sends nothing. GitHub pauses scheduled runs in a
  repo with no activity for 60 days.
- `hardhat.config.ts` now has a `sepolia` network that reads `SEPOLIA_RPC_URL` and
  `SEPOLIA_PRIVATE_KEY` from the environment only when it's used, for this script and for the deploy
  (`npx hardhat ignition deploy ignition/modules/BalongTestnet.ts --network sepolia`).

## Add and withdraw liquidity

Anyone can put USDC or a listed stock token into the one shared pool and get pool shares back.
`BalongPool` is itself the share token: "Balong Pool Share", symbol `BLP`, 18 decimals.

- `addLiquidity(token, amount, minShares, recipient, deadline)` values the deposit at the feed
  price and charges the same 0.3% as a swap, which stays in the pool. The first deposit gets one
  share per $1 (minus 1,000 tiny shares locked forever, against the empty-pool rounding trick);
  later deposits get `value x totalShares / poolValue`. Adding stops with `PriceUnavailable` while
  any stock the pool holds has no usable price, and while the pool is paused.
- `removeLiquidity(shares, minAmounts, recipient, deadline)` burns the shares and pays the same part
  of every reserve (USDC first, then each stock token). It needs no price, so it still works when a
  price is too old or the pool is paused.
- `previewAddLiquidity` and `previewRemoveLiquidity` give the same numbers before sending, and
  `poolValue()` says whether the pool can be valued right now.
- Swap fees stay in the pool, so every share is worth a little more after every swap.
- `fundReserve` is gone: the owner adds liquidity like anyone else.

On the page, "Add liquidity, share the fees" shows the deposit and withdrawal with the fee, the
shares you'd get and what you'd get back. Demo mode uses a sample wallet of 10,000 USDC that the
swap card shares, so a stock you bought can be added too. Live mode reads the shares that exist and
the value per share from the contract; adding and withdrawing go through your connected wallet
(see below).

## Connect a wallet

The "Connect wallet" button in the header (and on the swap and liquidity cards) opens the wallet
picker.

- **Live mode:** connects MetaMask or any browser wallet through wagmi and viem. The site asks the
  wallet to move to the site's chain (`NEXT_PUBLIC_CHAIN_ID`) and shows "Wrong network" with a
  switch button if the wallet moves away. The wallet signs every transaction itself; Balong never
  sees a private key and needs no new setting.
- **Swap, add and withdraw** send real transactions: the pool is allowed to take the exact amount
  first (one `approve`, only when the allowance is short), then the call goes with a 0.5% minimum
  and a 20-minute deadline. Each call is simulated first, so the pool's own refusal (old price,
  slippage, not enough liquidity) shows in plain words before the wallet opens. Balances are read
  from the chain and refresh after every transaction; on Sepolia the receipt links to Etherscan.
- **Demo mode:** a sample wallet with made-up funds is connected from the start. It can be
  disconnected and connected again from the header menu to try the flow; the browser wallet option
  is shown but only works in live mode.

Test tokens only: the testnet deploy mints its test USDC and stock tokens to the deployer, so a new
wallet needs test tokens sent to it before it can swap. WalletConnect (phone wallets) is not added
because it needs a project id key.

## Swap page

`/swap` gives one stock token the whole page: its feed price with a round-by-round chart (pick
"Last 12 rounds" or "All rounds"; hover, tap or use the arrow keys to read each round), the facts
the pool reads for it (feed, latest round, price age limit, amount in the pool, token contract,
issuer, official list state), and the swap card beside it. "Every tradable token" lists the rest
with Buy and Sell buttons; the choice goes into the address (`/swap?token=NVDAon&side=sell`), so a
link opens the same token and direction. The price ribbon on the home page links each stock here,
and the Overview / Swap menu sits in the header (at the bottom of the screen on phones). Demo and
live mode work the same way as on the home page.

## Your history

`/history` lists every swap and pool move of the connected wallet, newest first and grouped by
day, with the fee and the feed price each one used. Filters pick buys, sells or pool moves; open a
row for the time in your zone and in UTC, the block and the Etherscan link. A withdrawal shows each
token that came back. The swap receipt links here.

- **Demo mode:** a sample wallet with five made-up trades, plus whatever you swap, add or withdraw
  in this visit (marked "This visit").
- **Live mode, no saved history:** the page reads the pool's `Swap`, `LiquidityAdded` and
  `LiquidityRemoved` events straight from the chain for your address, from
  `NEXT_PUBLIC_POOL_FROM_BLOCK` (the pool's deploy block) or the last 50,000 blocks.
- **Live mode with Supabase:** `POST /api/history/sync` copies new pool events into
  `balong.transactions` (migration `supabase/migrations/20261228000000_balong_transactions.sql`),
  up to 50,000 blocks per call, and the page reads your rows from there. It needs the server-only
  `SUPABASE_SERVICE_ROLE_KEY`; the browser only reads, with the anon key. The `balong` schema has
  to be in the project's exposed schemas. If saving fails, the page says so and reads the chain.

## Official stock list (Supabase)

The pool only offers a token when the official list confirms it at the same contract address. The list lives in Supabase, in its own schema `balong` (Balong and Stampudu share one Supabase project), table `stocks`; see [`supabase/migrations/20261227000000_balong_registry.sql`](supabase/migrations/20261227000000_balong_registry.sql). Row level security lets the site only read it.

To turn it on:

1. Run the migration in the Supabase SQL editor (or `supabase db push`).
2. Add `balong` to the exposed schemas in the project's API settings, so the REST API can serve it.
3. Add one row per token after deploying to Sepolia, with the address from the deploy and the page where the issuer confirms the token:

```sql
insert into balong.stocks (chain_id, token_address, symbol, ticker, company, issuer, status, source_url, source_label, checked_on)
values (11155111, '0x…', 'NVDAon', 'NVDA', 'NVIDIA', 'Ondo', 'verified',
        'https://app.ondo.finance/assets/nvdaon', 'Ondo asset page', current_date);
```

4. Fill `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` (the public anon key, never the service role key).

How the list and the pool are matched: a confirmed token at the pool's address is **Tradable**; a pool token the list doesn't name is **Not on the list**, and one with a confirmed token's name at another address is a **Look-alike**. Both are hidden from the swap card. If the list can't be read in live mode, nothing is offered for swapping. Without the two Supabase settings, the section shows the sample list and says so.
