# Balong smart contract security review (Dec 28, 2026)

Reviewed: `contracts/contracts/BalongPool.sol` (pool, BLP share token, swaps, liquidity) and the
`MockAggregator.sol` mock. Method: read the code line by line; every clear finding was first proven
with a failing test, then fixed. Automated tools such as Slither have not been run yet.

## Fixed (tests in `contracts/test/Security.ts`)

1. **Medium: half-updated pool numbers during a withdrawal (read-only reentrancy).**
   `removeLiquidity` used to burn shares first, then reduce reserves and send tokens one by one.
   If one token has a transfer callback (like ERC-777), another contract reading `poolValue()` and
   `totalSupply()` in the middle saw the supply already lowered but the stock reserves not yet, so
   one share looked far more expensive. A protocol using the BLP price as collateral could be
   fooled. Now every slippage check and every reserve reduction happens first, then the shares are
   burned, then the tokens are sent. The test uses a mock USDC that calls a probe on transfer:
   before the fix the probe saw a wrong pool value, after it the value matches the final state.
2. **Low: the pool's own share token could be listed as a stock.** `listStock(pool, ...)` used to
   be accepted, although BLP's value comes from the pool itself (a circular value). It is now
   refused with `InvalidToken`.
3. **Info: a misleading comment in `addLiquidity`** ("pool value before the token comes in",
   although the token is pulled first). The behavior was already right, because the pool is valued
   from `reserveOf`, so only the comment was corrected.

## Already safe (checked, unchanged)

- Every function that changes the pool's contents uses `nonReentrant`; token transfers go through
  `SafeERC20`.
- Balances use internal accounting (`reserveOf`), so tokens sent straight to the pool can't move
  the share price (there is a test for it). Fee-on-transfer tokens are counted by the amount that
  actually arrived.
- Rounding always favors the pool: fees round up, swap output and shares round down.
- The first deposit locks 1,000 shares forever, so the "nearly empty pool" trick doesn't work.
- Swaps, deposits and withdrawals have slippage limits (`minOut`, `minShares`, `minAmounts`) and a
  deadline.
- Feed prices are checked: positive, not from the future, not older than `maxPriceAge` (at most
  7 days). `poolSnapshot` never reverts, even with a broken feed.
- Withdrawals still work while the pool is paused or a price is stale; the owner uses
  `Ownable2Step`.
- The mock feed can only be changed by its owner (the deployer).

## Not fixed yet (needs the owner's decision, or is how the design works)

- **The owner is highly trusted.** The owner can list any token with any feed; a fake feed could
  drain the pool's USDC. The deployer alone is fine for this testnet; a real deployment needs a
  multisig or a timelock.
- **Trading ahead of a feed update.** The pool trades exactly at the feed price. Anyone who knows
  the real price has already moved (or sees a pending `setAnswer` transaction) can swap first and
  profit from liquidity providers. The 0.3% fee only covers small moves. On testnet the price sender
  runs every 6 hours, so this gap is real. Later options: more frequent updates, a buy/sell spread,
  or a short delay.
- **Chainlink's sane price bounds (min/max answer) are not checked.**
- **Rebasing tokens or stock splits.** Because of internal accounting, extra tokens from a split or
  rebase get stuck in the pool (there is no skim function). Feed and token must also follow the same
  split.
- **A broken feed blocks new deposits.** While the pool still holds a stock whose feed is broken,
  new deposits stop (`PriceUnavailable`) until the feed works again. Swaps of other stocks and
  withdrawals keep working.
- **Edge case:** if every provider leaves and what remains (the locked 1,000 shares) is worth
  0 USDC, a new deposit fails with `EmptyPool`.
- **The price sender** (PR #13) sends the old price again when the price source fails, so swaps keep
  working. That means swaps can run at an old price; the run is marked red so it gets noticed.
