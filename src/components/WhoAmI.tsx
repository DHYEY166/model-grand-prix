"use client";

export type Who = { ok: boolean; account?: string | null; region?: string; mode?: string; message?: string };

/** Small header pill showing whether this deployment can reach AWS (/api/whoami). */
export function WhoAmI({ who }: { who: Who | null }) {
  const ok = who?.ok;
  return (
    <span
      title={who?.ok ? `${who.mode} · ${who.region}` : who?.message}
      className="inline-flex items-center gap-2 rounded-full border border-line bg-panel px-3 py-1 font-mono text-[11px] text-muted"
    >
      <span className={`h-2 w-2 rounded-full ${who == null ? "animate-pulse bg-muted" : ok ? "bg-[#3BE08B]" : "bg-[#FF5A5A]"}`} />
      {who == null ? "checking AWS…" : ok ? `AWS ${who.account} · ${who.region}` : "AWS not connected · replay works"}
    </span>
  );
}
