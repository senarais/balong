"use client";

// Feature 3: the list of official, confirmed tokenized stocks.
// - Issuer filter: Kibo UI "Pill" (MIT) https://www.kibo-ui.com/components/pill
// - Status of each token: Kibo UI "Status" (MIT) https://www.kibo-ui.com/components/status
// - The sortable list follows the form of Kibo UI "Table" https://www.kibo-ui.com/components/table
//   (column headers that sort, with up/down arrows). Its code needs TanStack Table and Jotai, so it
//   is rebuilt here as a plain table instead of copied.
import { ArrowDownIcon, ArrowUpIcon, ChevronsUpDownIcon, ExternalLink, ShieldAlert } from "lucide-react";
import { useMemo, useState } from "react";
import { usePool } from "@/components/pool-provider";
import { useRegistry } from "@/components/registry-provider";
import { Pill } from "@/components/ui/pill";
import { Status, StatusIndicator, StatusLabel, type StatusTone } from "@/components/ui/status";
import { stockColor } from "@/lib/stock-colors";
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
    <section id="stocks" aria-labelledby="stocks-title" className="terang bg-white">
      <div className="mx-auto max-w-[1240px] px-5 py-16 md:py-22">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <h2 id="stocks-title" className="judul-besar max-w-[13ch]">
            No look-alikes get in
          </h2>
          <p className="teks mt-6 max-w-[58ch] text-tinta-lembut">
            Each token is checked against the issuer&apos;s own page. The pool offers it only when the contract address
            matches this list.
          </p>
        </div>
        {registry.source === "contoh" ? (
          <span className="label-pil">Sample list</span>
        ) : (
          <span className="label-pil">From Supabase</span>
        )}
      </div>

      {registry.listMissing && (
        <p className="mt-8 rounded-[20px] bg-koi-muda p-5 text-[16px] text-koi-tua">
          The pool is live, but the list&apos;s settings are missing, so these are sample entries checked against a
          sample pool.
        </p>
      )}

      {registry.status === "loading" && (
        <p role="status" className="teks mt-12 text-tinta-lembut">
          Reading the official list and the pool…
        </p>
      )}
      {registry.status === "error" && (
        <div role="alert" className="mt-10 rounded-[20px] bg-kabut p-6 text-[16px]">
          <p className="font-semibold text-turun">Couldn&apos;t check the official list.</p>
          <p className="mt-1 text-tinta-lembut">{registry.message}</p>
          <p className="mt-1 text-tinta-lembut">Until it can be checked, nothing is offered for swapping.</p>
          <button
            type="button"
            onClick={() => {
              registry.reload();
              if (pool?.pool.status === "error") pool.reload();
            }}
            className="tombol tombol-isi mt-5"
          >
            Try again
          </button>
        </div>
      )}

      {registry.status === "ready" && (
        <>
          <p className="mt-10 text-[16px] text-tinta-lembut" aria-live="polite">
            <span className="font-semibold text-tinta">{count(["tradable"])} tradable</span>
            {`, ${count(["paused", "not-in-pool"])} confirmed but not trading, ${count(["pending"])} being checked, ${count(["rejected"])} refused`}
          </p>
          {hidden > 0 && (
            <p role="alert" className="mt-4 flex gap-2 rounded-[20px] bg-turun/8 p-5 text-[16px] text-turun">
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

          <div className="mt-8 hidden md:block">
            <table className="w-full text-left text-[16px]">
              <caption className="sr-only">Official tokenized stocks and whether Balong trades them</caption>
              <thead className="border-b-2 border-tinta text-[14px] text-tinta-lembut">
                <tr>
                  <SortHeader label="Token" k="token" sort={sort} onSort={toggleSort} />
                  <SortHeader label="Issuer" k="issuer" sort={sort} onSort={toggleSort} />
                  <th scope="col" className="px-4 py-3 font-semibold">
                    Contract
                  </th>
                  <th scope="col" className="px-4 py-3 font-semibold">
                    Checked on
                  </th>
                  <SortHeader label="Status" k="status" sort={sort} onSort={toggleSort} />
                </tr>
              </thead>
              <tbody>
                {shown.map((row) => (
                  <tr key={row.key} className="border-b border-garis">
                    <td className="py-4 pr-4">
                      <TokenCell row={row} />
                    </td>
                    <td className="px-4 py-4">{row.issuer}</td>
                    <td className="px-4 py-4">
                      <Address value={row.address} />
                    </td>
                    <td className="px-4 py-4">
                      <Source row={row} />
                    </td>
                    <td className="px-4 py-4">
                      <StateBadge state={row.state} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="mt-6 border-t-2 border-tinta md:hidden" aria-label="Official tokenized stocks">
            {shown.map((row) => (
              <li key={row.key} className="border-b border-garis py-5">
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
      </div>
    </section>
  );
}

function SortHeader({ label, k, sort, onSort }: { label: string; k: SortKey; sort: Sort; onSort: (k: SortKey) => void }) {
  const active = sort.key === k;
  const Icon = !active ? ChevronsUpDownIcon : sort.dir === "asc" ? ArrowUpIcon : ArrowDownIcon;
  return (
    <th scope="col" aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"} className="px-2 py-1.5 font-semibold first:pl-0 [&:first-child>button]:-ml-2">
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
      <span
        aria-hidden="true"
        className="size-9 shrink-0 rounded-full"
        style={{ background: row.state === "tradable" ? stockColor(row.ticker) : "var(--riak)" }}
      />
      <div>
        <p className="judul-kecil">{row.symbol}</p>
        <p className="text-[13px] text-tinta-lembut">
          {row.company}, {row.ticker}
        </p>
      </div>
    </div>
  );
}

function Address({ value }: { value: string | null }) {
  if (!value) return <span className="text-tinta-lembut">Not set yet</span>;
  return (
    <code title={value} className="angka text-[14px]">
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
          className="inline-flex items-center gap-1 font-semibold text-[15px] underline decoration-garis decoration-2 underline-offset-4 hover:decoration-tinta"
        >
          {sourceLabel}
          <ExternalLink className="size-3" aria-hidden="true" />
          <span className="sr-only">(opens in a new tab)</span>
        </a>
      ) : (
        <span>{sourceLabel}</span>
      )}
      <span className="angka mt-1 block text-[13px] text-tinta-lembut">{checkedOn || "Not checked yet"}</span>
      {note && <span className="block max-w-[44ch] text-[13px] text-tinta-lembut">{note}</span>}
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
