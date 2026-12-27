-- Balong feature 3: the official list of tokenized stocks.
-- Balong and Stampudu share one Supabase project, so Balong keeps its tables in its own schema.
-- The site reads this list with the public anon key, so row level security allows reading only.
-- Rows are added by hand (SQL editor or the service role), never from the site.

create schema if not exists balong;

create table if not exists balong.stocks (
  id bigint generated always as identity primary key,
  chain_id integer not null check (chain_id > 0),
  token_address text check (token_address ~ '^0x[0-9a-fA-F]{40}$'),
  symbol text not null check (length(symbol) between 1 and 20),
  ticker text not null check (length(ticker) between 1 and 10),
  company text not null,
  issuer text not null,
  status text not null check (status in ('verified', 'pending', 'rejected')),
  source_url text not null check (source_url ~ '^https://'),
  source_label text not null default 'Source',
  checked_on date not null,
  note text,
  -- A confirmed token must name the contract it was confirmed at.
  constraint verified_needs_address check (status <> 'verified' or token_address is not null)
);

-- One row per contract on each chain; addresses are compared without case.
create unique index if not exists stocks_chain_address_key
  on balong.stocks (chain_id, lower(token_address))
  where token_address is not null;

alter table balong.stocks enable row level security;

drop policy if exists "Anyone can read the official list" on balong.stocks;
create policy "Anyone can read the official list"
  on balong.stocks for select
  to anon, authenticated
  using (true);

grant usage on schema balong to anon, authenticated;
grant select on balong.stocks to anon, authenticated;
