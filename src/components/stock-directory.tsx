"use client";

// Feature 3: the list of official, confirmed tokenized stocks.
// - Issuer filter: Kibo UI "Pill" (MIT) https://www.kibo-ui.com/components/pill
// - Status of each token: Kibo UI "Status" (MIT) https://www.kibo-ui.com/components/status
// - The sortable list follows the form of Kibo UI "Table" https://www.kibo-ui.com/components/table
//   (column headers that sort, with up/down arrows). Its code needs TanStack Table and Jotai, so it
//   is rebuilt here as a plain table instead of copied.
import { ArrowDownIcon, ArrowUpIcon, ChevronsUpDownIcon, ExternalLink, RotateCw, ShieldAlert } from "lucide-react";
import { useMemo, useState } from "react";
import { usePool } from "@/components/pool-provider";
import { useRegistry } from "@/components/registry-provider";
import { TokenIcon } from "@/components/token-icon";
import { Pill } from "@/components/ui/pill";
import { Status, StatusIndicator, StatusLabel, type StatusTone } from "@/components/ui/status";
import { STATE_ORDER, type DirectoryRow, type DirectoryState } from "@/lib/registry";
import { cn } from "@/lib/utils";

export const STATE_TEXT: Record<DirectoryState, { label: string; tone: StatusTone; help: string }> = {
  tradable: { label: "Tradable", tone: "ok", help: "Confirmed by the issuer and listed in the pool at the same address." },
  paused: { label: "Paused in pool", tone: "off", help: "Confirmed, but the pool has stopped trading it for now." },
  "not-in-pool": { label: "Not in pool yet", tone: "off", help: "Confirmed, but the pool doesn't hold it yet." },
  pending: { label: "Being checked", tone: "wait", help: "Not confirmed yet, so it can't be traded." },
  rejected: { label: "Refused", tone: "alert", help: "Checked and refused. It is never traded." },
  unconfirmed: { label: "Not on the list", tone: "alert", help: "The pool holds it, but the list doesn't confirm it. Hidden from swapping." },
  "look-alike": { label: "Look-alike", tone: "alert", help: "Same name as a confirmed token at another address. Hidden from swapping." },
};

type SortKey = "token" | "issuer" | "status";
type Sort = { key: SortKey; dir: "asc" | "desc" };

const shortAddress = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;

function compare(a: DirectoryRow, b: DirectoryRow, key: SortKey) {
  if (key === "status") return STATE_ORDER.indexOf(a.state) - STATE_ORDER.indexOf(b.state);
  if (key === "issuer") return a.issuer.localeCompare(b.issuer) || a.symbol.localeCompare(b.symbol);
  return a.company.localeCompare(b.company) || a.symbol.localeCompare(b.symbol);
}

export function StockDirectory() {
  const registry = useRegistry();
  const pool = usePool();
  const [issuer, setIssuer] = useState<string | null>(null);
  const [sort, setSort] = useState<Sort>({ key: "status", dir: "asc" });

  const rows = useMemo(() => registry?.rows ?? [], [registry]);
  const issuers = useMemo(() => {
    const counts = new Map<string, number>();
    for (const r of rows) counts.set(r.issuer, (counts.get(r.issuer) ?? 0) + 1);
    return [...counts.keys()].sort((a, b) => counts.get(b)! - counts.get(a)! || a.localeCompare(b));
  }, [rows]);
  const shown = useMemo(() => {
    const list = issuer ? rows.filter((r) => r.issuer === issuer) : rows;
    const sign = sort.dir === "asc" ? 1 : -1;
    return [...list].sort((a, b) => sign * compare(a, b, sort.key) || compare(a, b, "token"));
  }, [rows, issuer, sort]);

  if (!registry) return null;
  const count = (states: DirectoryState[]) => rows.filter((r) => states.includes(r.state)).length;
  const hidden = count(["unconfirmed", "look-alike"]);
  const toggleSort = (key: SortKey) =>
    setSort((s) => (s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: "asc" }));

  return (
    <section id="stocks" aria-labelledby="stocks-title" className="mx-auto max-w-[1120px] px-5 pt-24">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 id="stocks-title" className="text-[26px] font-semibold tracking-tight">
            The official list
          </h2>
          <p className="mt-2 max-w-[62ch] text-[15px] text-tinta-lembut">
            Balong only trades tokenized stocks that their issuer has confirmed. Each token was checked on the
            issuer&apos;s own page, and the pool offers it only when the contract address matches the list.
          </p>
        </div>
        {registry.source === "contoh" ? (
          <span className="rounded-full bg-koi-muda px-2.5 py-1 text-[12px] font-medium text-koi-tua">Sample list</span>
        ) : (
          <span className="rounded-full bg-riak px-2.5 py-1 text-[12px] font-medium text-lumut-tua">From Supabase</span>
        )}
      </div>

      {registry.listMissing && (
        <p className="mt-4 rounded-[16px] bg-koi-muda px-4 py-3 text-[14px] text-koi-tua">
          The pool is live, but the list&apos;s settings are missing, so these are sample entries checked against a
          sample pool.
        </p>
      )}

      {registry.status === "loading" && (
        <p role="status" className="mt-8 text-[15px] text-tinta-lembut">
          Reading the official list and the pool…
        </p>
      )}
      {registry.status === "error" && (
        <div role="alert" className="mt-8 rounded-[16px] border border-turun/30 bg-turun/5 p-4 text-[14px]">
          <p className="font-semibold text-turun">Couldn&apos;t check the official list.</p>
          <p className="mt-1 text-tinta-lembut">{registry.message}</p>
          <p className="mt-1 text-tinta-lembut">Until it can be checked, nothing is offered for swapping.</p>
          <button
            type="button"
            onClick={() => {
              registry.reload();
              if (pool?.pool.status === "error") pool.reload();
            }}
            className="mt-3 inline-flex cursor-pointer items-center gap-2 rounded-full border border-garis bg-permukaan px-3 py-1.5 font-medium hover:bg-riak/50"
          >
            <RotateCw className="size-3.5" aria-hidden="true" /> Try again
          </button>
        </div>
      )}

      {registry.status === "ready" && (
        <>
          <p className="mt-6 text-[14px] text-tinta-lembut" aria-live="polite">
            <span className="font-semibold text-tinta">{count(["tradable"])} tradable</span>
            {` · ${count(["paused", "not-in-pool"])} confirmed, not trading · ${count(["pending"])} being checked · ${count(["rejected"])} refused`}
          </p>
          {hidden > 0 && (
            <p role="alert" className="mt-3 flex gap-2 rounded-[16px] bg-turun/8 px-4 py-3 text-[14px] text-turun">
              <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              {hidden === 1 ? "1 token in the pool is" : `${hidden} tokens in the pool are`} not confirmed by the list,
              so the swap card hides {hidden === 1 ? "it" : "them"}.
            </p>
          )}

          <div role="group" aria-label="Filter by issuer" className="mt-5 flex flex-wrap gap-2">
            <Pill pressed={issuer === null} count={rows.length} onClick={() => setIssuer(null)}>
              All issuers
            </Pill>
            {issuers.map((name) => (
              <Pill
                key={name}
                pressed={issuer === name}
                count={rows.filter((r) => r.issuer === name).length}
                onClick={() => setIssuer(issuer === name ? null : name)}
              >
                {name}
              </Pill>
            ))}
          </div>

          <div className="mt-5 hidden overflow-hidden rounded-[24px] border border-garis bg-permukaan md:block">
            <table className="w-full text-left text-[14px]">
              <caption className="sr-only">Official tokenized stocks and whether Balong trades them</caption>
              <thead className="border-b border-garis bg-kabut/60 text-[13px] text-tinta-lembut">
                <tr>
                  <SortHeader label="Token" k="token" sort={sort} onSort={toggleSort} />
                  <SortHeader label="Issuer" k="issuer" sort={sort} onSort={toggleSort} />
                  <th scope="col" className="px-4 py-3 font-medium">
                    Contract
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Checked on
                  </th>
                  <SortHeader label="Status" k="status" sort={sort} onSort={toggleSort} />
                </tr>
              </thead>
              <tbody>
                {shown.map((row) => (
                  <tr key={row.key} className="border-b border-garis/70 last:border-0">
                    <td className="px-4 py-3">
                      <TokenCell row={row} />
                    </td>
                    <td className="px-4 py-3">{row.issuer}</td>
                    <td className="px-4 py-3">
                      <Address value={row.address} />
                    </td>
                    <td className="px-4 py-3">
                      <Source row={row} />
                    </td>
                    <td className="px-4 py-3">
                      <StateBadge state={row.state} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="mt-5 space-y-3 md:hidden" aria-label="Official tokenized stocks">
            {shown.map((row) => (
              <li key={row.key} className="rounded-[20px] border border-garis bg-permukaan p-4">
                <div className="flex items-start justify-between gap-3">
                  <TokenCell row={row} />
                  <StateBadge state={row.state} />
                </div>
                <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[13px]">
                  <dt className="text-tinta-lembut">Issuer</dt>
                  <dd>{row.issuer}</dd>
                  <dt className="text-tinta-lembut">Contract</dt>
                  <dd>
                    <Address value={row.address} />
                  </dd>
                  <dt className="text-tinta-lembut">Checked on</dt>
                  <dd>
                    <Source row={row} />
                  </dd>
                </dl>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

function SortHeader({ label, k, sort, onSort }: { label: string; k: SortKey; sort: Sort; onSort: (k: SortKey) => void }) {
  const active = sort.key === k;
  const Icon = !active ? ChevronsUpDownIcon : sort.dir === "asc" ? ArrowUpIcon : ArrowDownIcon;
  return (
    <th scope="col" aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"} className="px-2 py-1.5 font-medium">
      <button
        type="button"
        onClick={() => onSort(k)}
        className={cn("inline-flex cursor-pointer items-center gap-1.5 rounded-[10px] px-2 py-1.5 hover:bg-riak/60", active && "text-tinta")}
      >
        {label}
        <Icon className="size-3.5" aria-hidden="true" />
      </button>
    </th>
  );
}

function TokenCell({ row }: { row: DirectoryRow }) {
  return (
    <div className="flex items-center gap-3">
      <TokenIcon symbol={row.ticker} className="size-9" />
      <div>
        <p className="font-semibold">{row.symbol}</p>
        <p className="text-[13px] text-tinta-lembut">
          {row.company} · {row.ticker}
        </p>
      </div>
    </div>
  );
}

function Address({ value }: { value: string | null }) {
  if (!value) return <span className="text-tinta-lembut">Not set yet</span>;
  return (
    <code title={value} className="angka rounded-[8px] bg-kabut px-1.5 py-0.5 text-[13px]">
      <span aria-hidden="true">{shortAddress(value)}</span>
      <span className="sr-only">{value}</span>
    </code>
  );
}

function Source({ row }: { row: DirectoryRow }) {
  if (!row.entry) return <span className="text-tinta-lembut">No record</span>;
  const { sourceUrl, sourceLabel, checkedOn, note } = row.entry;
  return (
    <span className="block">
      {sourceUrl ? (
        <a
          href={sourceUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 font-medium text-lumut hover:underline"
        >
          {sourceLabel}
          <ExternalLink className="size-3" aria-hidden="true" />
          <span className="sr-only">(opens in a new tab)</span>
        </a>
      ) : (
        <span>{sourceLabel}</span>
      )}
      <span className="angka block text-[12px] text-tinta-lembut">{checkedOn || "Not checked yet"}</span>
      {note && <span className="block text-[12px] text-tinta-lembut">{note}</span>}
    </span>
  );
}

function StateBadge({ state }: { state: DirectoryState }) {
  const s = STATE_TEXT[state];
  return (
    <Status tone={s.tone} title={s.help}>
      <StatusIndicator />
      <StatusLabel>{s.label}</StatusLabel>
    </Status>
  );
}
