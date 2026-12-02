"use client";

import { motion } from "motion/react";
import { PERSONAS } from "@/config/personas";
import { formatMs, formatUsd } from "@/lib/cost";
import type { LaneState, RaceState } from "@/lib/race-state";

function order(lanes: LaneState[]): LaneState[] {
  const rank = (l: LaneState) => (l.status === "done" ? 0 : l.status === "running" ? 1 : l.status === "error" ? 3 : 2);
  return [...lanes].sort((a, b) => {
    const r = rank(a) - rank(b);
    if (r) return r;
    if (a.status === "done") return (a.totalMs ?? 0) - (b.totalMs ?? 0);
    return b.progress - a.progress;
  });
}

function StatusPill({ l }: { l: LaneState }) {
  const map: Record<LaneState["status"], [string, string]> = {
    grid: ["ON GRID", "text-muted"],
    waiting: ["REACTING", "text-muted animate-pulse"],
    running: ["RACING", "text-[#7FD3FF]"],
    done: ["FINISHED", "text-[#3BE08B]"],
    error: ["DNF", "text-[#FF5A5A]"],
  };
  const [label, cls] = map[l.status];
  return <span className={`font-mono text-[10px] tracking-widest ${cls}`}>{label}</span>;
}

export function TimingTower({ race }: { race: RaceState }) {
  const rows = order(race.lanes);
  return (
    <div className="rounded-2xl border border-line bg-panel/90 p-3 backdrop-blur">
      <div className="mb-2 flex items-center justify-between px-1">
        <h3 className="font-display text-sm font-semibold tracking-[0.2em] text-ink">TIMING TOWER</h3>
        <span className="font-mono text-[11px] text-muted">{formatMs(race.clockMs)}</span>
      </div>
      <div className="space-y-1.5">
        {rows.map((l, i) => {
          const p = PERSONAS[l.lane];
          return (
            <motion.div
              layout
              key={l.lane}
              transition={{ type: "spring", stiffness: 500, damping: 40 }}
              className="grid grid-cols-[22px_6px_1fr] items-center gap-2 rounded-lg bg-[#0d1322] px-2 py-1.5"
            >
              <span className="text-center font-mono text-sm font-bold text-ink">{l.status === "error" ? "–" : i + 1}</span>
              <span className="h-8 w-1.5 rounded-full" style={{ background: p.livery.primary }} />
              <div className="min-w-0">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="truncate font-display text-[13px] font-semibold text-ink">{p.short}</span>
                  <StatusPill l={l} />
                </div>
                <div className="mt-0.5 grid grid-cols-4 gap-1 font-mono text-[10.5px] tabular-nums text-muted">
                  <span title="Time to first token (lights-out reaction)">⚡{formatMs(l.ttftMs)}</span>
                  <span title="Total latency, server clock">⏱{formatMs(l.totalMs)}</span>
                  <span title="Output tokens">{l.usage ? `${l.usage.outputTokens}t` : "—"}</span>
                  <span title="True cost (Tier 0: equals sticker)" className="text-right text-ink">{formatUsd(l.trueCost)}</span>
                </div>
              </div>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
