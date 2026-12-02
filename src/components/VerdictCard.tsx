"use client";

import { motion } from "motion/react";
import { PERSONAS } from "@/config/personas";
import { formatUsd } from "@/lib/cost";
import type { JudgeState, Verdict } from "@/lib/post-race";

export function VerdictCard({ verdict, judge }: { verdict: Verdict; judge: JudgeState }) {
  if (!verdict.winner) return null;
  const w = verdict.winner;
  const p = PERSONAS[w.lane];
  return (
    <motion.section
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="mt-4 rounded-2xl border border-gold/50 bg-gradient-to-r from-[#1b1830] to-panel p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.25em] text-gold">Verdict · checkered flag</p>
          <h2 className="mt-1 font-display text-2xl font-bold text-ink">
            Ship: <span style={{ color: p.livery.accent }}>{p.name}</span>
          </h2>
          <p className="mt-1 max-w-3xl text-sm text-muted">{verdict.why}</p>
          {judge.status === "running" && <p className="mt-1 text-xs text-gold">Judge is scoring correctness…</p>}
          {judge.status === "unavailable" && <p className="mt-1 text-xs text-[#FF8A8A]">Judge unavailable{judge.message ? `: ${judge.message.slice(0, 120)}` : ""}</p>}
        </div>
        <div className="rounded-xl border border-line bg-[#0b111e] px-4 py-2 text-right font-mono text-[11px] text-muted">
          <div className="uppercase tracking-[0.18em]">Judging cost {judge.sample ? "(sample)" : ""}</div>
          <div className="text-sm text-ink">{judge.cost != null ? formatUsd(judge.cost) : "—"}</div>
          <div>{judge.usage ? `${judge.usage.inputTokens} in / ${judge.usage.outputTokens} out · Nova 2 Lite` : "Nova 2 Lite judge"}</div>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-2 font-mono text-[11px]">
        {[...verdict.rows].sort((a, b) => b.composite - a.composite).map((r, i) => (
          <span key={r.lane} className={`rounded-md px-2 py-1 ${i === 0 ? "bg-gold text-[#0A0E1A]" : "bg-[#0d1322] text-muted"}`}>
            P{i + 1} {PERSONAS[r.lane].short} · score {(r.composite * 100).toFixed(0)}
          </span>
        ))}
      </div>
    </motion.section>
  );
}
