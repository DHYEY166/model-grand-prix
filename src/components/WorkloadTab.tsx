"use client";

import { useState } from "react";
import suite from "@/config/suites/chargebacks.json";
import { PERSONAS } from "@/config/personas";
import { RACE_LANES, type LaneId } from "@/config/models.config";
import type { QueryType } from "@/config/query-types";
import { formatMs, formatUsd, stickerCost } from "@/lib/cost";
import { checkJson } from "@/lib/json-check";
import { postRace, readSse } from "@/lib/use-race";

/**
 * Workload mode, Tier 1 SCAFFOLD.
 * Already wired: runs every suite item through the same POST /api/race, one
 * item at a time, and averages TTFT, latency, sticker cost and JSON pass rate.
 * Next (Tier 1): constraint knockouts, blind judge, winner per task type,
 * verdict memo, cost-at-scale slider on true cost, CSV / Markdown export.
 */
interface Agg {
  runs: number;
  done: number;
  ttft: number;
  total: number;
  cost: number;
  jsonOk: number;
  errors: number;
}

const empty = (): Agg => ({ runs: 0, done: 0, ttft: 0, total: 0, cost: 0, jsonOk: 0, errors: 0 });

export function WorkloadTab({ accessCode }: { accessCode?: string }) {
  const [running, setRunning] = useState(false);
  const [item, setItem] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [agg, setAgg] = useState<Record<LaneId, Agg> | null>(null);

  async function run() {
    setRunning(true);
    setError(null);
    const acc = Object.fromEntries(RACE_LANES.map((l) => [l.id, empty()])) as Record<LaneId, Agg>;
    try {
      for (let i = 0; i < suite.items.length; i++) {
        setItem(i + 1);
        const res = await postRace(`${suite.instruction}\n\n---\n${suite.items[i]}`, suite.type as QueryType, accessCode);
        if (!res.ok || !res.body) {
          const body = (await res.json().catch(() => ({}))) as { message?: string };
          throw new Error(body.message ?? `HTTP ${res.status}`);
        }
        const text: Record<string, string> = {};
        const ttft: Record<string, number> = {};
        for await (const ev of readSse(res)) {
          if (ev.t === "first_token") ttft[ev.lane] = ev.ms;
          if (ev.t === "delta") text[ev.lane] = (text[ev.lane] ?? "") + ev.text;
          if (ev.t === "lane_error") {
            acc[ev.lane].runs++;
            acc[ev.lane].errors++;
          }
          if (ev.t === "lane_done") {
            const a = acc[ev.lane];
            const modelId = RACE_LANES.find((l) => l.id === ev.lane)!.modelId;
            a.runs++;
            a.done++;
            a.ttft += ttft[ev.lane] ?? ev.ms;
            a.total += ev.ms;
            a.cost += stickerCost(modelId, ev.usage) ?? 0;
            if (checkJson(text[ev.lane] ?? "").valid) a.jsonOk++;
          }
        }
        setAgg({ ...acc });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setRunning(false);
    }
  }

  return (
    <section className="rounded-2xl border border-line bg-panel p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.25em] text-gold">Workload mode · Tier 1 scaffold</p>
          <h2 className="mt-1 font-display text-2xl font-semibold text-ink">Race the whole season, not one lap</h2>
          <p className="mt-2 max-w-2xl text-sm text-muted">
            Runs a preset suite through every car using the same <code className="font-mono text-ink">/api/race</code> route and averages the
            results. The decision layer (constraints, judge, winner per task type, verdict memo, cost at scale) lands next.
          </p>
        </div>
        <button
          onClick={run}
          disabled={running}
          className="rounded-xl bg-gold px-5 py-2.5 font-display text-sm font-bold tracking-wider text-[#0A0E1A] transition hover:brightness-110 disabled:opacity-50"
        >
          {running ? `Running ${item}/${suite.items.length}…` : `Run "${suite.label}"`}
        </button>
      </div>

      <ol className="mt-5 grid gap-2 md:grid-cols-5">
        {suite.items.map((t, i) => (
          <li key={i} className={`rounded-lg border border-line bg-[#0b111e] p-2.5 text-[11.5px] text-muted ${running && item === i + 1 ? "ring-1 ring-gold" : ""}`}>
            <span className="font-mono text-gold">#{i + 1}</span> {t}
          </li>
        ))}
      </ol>

      {error && (
        <p className="mt-4 rounded-lg border border-[#FF5A5A]/40 bg-[#FF5A5A]/10 p-3 text-sm text-[#FFB3B3]">{error}</p>
      )}

      {agg && (
        <table className="mt-5 w-full text-left font-mono text-[12px] tabular-nums">
          <thead className="text-[10px] uppercase tracking-[0.18em] text-muted">
            <tr>
              <th className="py-2">Car</th>
              <th>Finished</th>
              <th>Avg TTFT</th>
              <th>Avg latency</th>
              <th>Avg cost / case</th>
              <th>JSON pass</th>
            </tr>
          </thead>
          <tbody>
            {RACE_LANES.map((l) => {
              const a = agg[l.id];
              return (
                <tr key={l.id} className="border-t border-line text-ink">
                  <td className="py-2 font-display">{PERSONAS[l.id].short}</td>
                  <td>{a.done}/{a.runs}</td>
                  <td>{a.done ? formatMs(a.ttft / a.done) : "—"}</td>
                  <td>{a.done ? formatMs(a.total / a.done) : "—"}</td>
                  <td>{a.done ? formatUsd(a.cost / a.done) : "—"}</td>
                  <td>{a.done ? `${Math.round((a.jsonOk / a.done) * 100)}%` : "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}

      <div className="mt-6 grid gap-2 text-[12px] text-muted md:grid-cols-3">
        {["Constraint knockouts (black flag)", "Blind judge + podium + verdict memo", "Cost-at-scale slider · CSV/MD export"].map((t) => (
          <div key={t} className="rounded-lg border border-dashed border-line p-3">
            <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-gold/80">Next</span>
            <div className="mt-1 text-ink/80">{t}</div>
          </div>
        ))}
      </div>
    </section>
  );
}
