-- Balong feature 9: every user's transaction history (swaps, adding and withdrawing liquidity).
-- The rows are copies of public BalongPool events, so anyone may read them (the site reads them with
-- the anon key). Only the site's server writes them, with the service role key, through
-- /api/history/sync. sync_state keeps the last block copied for each pool and is not readable by
-- the anon key at all.
-- Amounts stay as whole-number text (token units), because JSON numbers lose digits past 2^53.

create schema if not exists balong;

create table if not exists balong.transactions (
  chain_id integer not null check (chain_id > 0),
  pool text not null check (pool ~ '^0x[0-9a-f]{40}$'),
  tx_hash text not null check (tx_hash ~ '^0x[0-9a-f]{64}$'),
  log_index integer not null check (log_index >= 0),
  block_number bigint not null check (block_number >= 0),
  block_time timestamptz not null,
  kind text not null check (kind in ('buy', 'sell', 'add', 'remove')),
  -- Who sent it (trader or provider) and who received the tokens; lowercase addresses.
  account text not null check (account ~ '^0x[0-9a-f]{40}$'),
  recipient text not null check (recipient ~ '^0x[0-9a-f]{40}$'),
  -- The stock token for swaps, the deposited token for adds, empty for withdrawals.
  token text check (token ~ '^0x[0-9a-f]{40}$'),
  amount_in text not null default '0' check (amount_in ~ '^[0-9]{1,78}$'),
  amount_out text not null default '0' check (amount_out ~ '^[0-9]{1,78}$'),
  fee_usdc text not null default '0' check (fee_usdc ~ '^[0-9]{1,78}$'),
  -- Feed price used by a swap (feed decimals), 0 for liquidity.
  price text not null default '0' check (price ~ '^[0-9]{1,78}$'),
  -- Pool shares minted (add) or burned (remove).
  shares text not null default '0' check (shares ~ '^[0-9]{1,78}$'),
  value_usdc text not null default '0' check (value_usdc ~ '^[0-9]{1,78}$'),
  -- Withdrawals: [{"token": "0x…", "amount": "123"}], one entry per token paid out.
  payouts jsonb not null default '[]'::jsonb check (jsonb_typeof(payouts) = 'array'),
  indexed_at timestamptz not null default now(),
  primary key (chain_id, tx_hash, log_index)
);

create index if not exists transactions_account_idx
  on balong.transactions (chain_id, account, block_number desc);
create index if not exists transactions_recipient_idx
  on balong.transactions (chain_id, recipient, block_number desc);

create table if not exists balong.sync_state (
  chain_id integer not null check (chain_id > 0),
  pool text not null check (pool ~ '^0x[0-9a-f]{40}$'),
  last_block bigint not null check (last_block >= 0),
  updated_at timestamptz not null default now(),
  primary key (chain_id, pool)
);

alter table balong.transactions enable row level security;
alter table balong.sync_state enable row level security;

drop policy if exists "Anyone can read transaction history" on balong.transactions;
create policy "Anyone can read transaction history"
  on balong.transactions for select
  to anon, authenticated
  using (true);

-- No insert, update or delete policy: the anon and authenticated keys can only read.
grant usage on schema balong to anon, authenticated;
grant select on balong.transactions to anon, authenticated;

-- The service role (server only) copies events in; it bypasses row level security by design.
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant usage on schema balong to service_role;
    grant select, insert, update on balong.transactions, balong.sync_state to service_role;
  end if;
end
$$;
