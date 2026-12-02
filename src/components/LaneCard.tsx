"use client";

import { useEffect, useRef } from "react";
import { PERSONAS } from "@/config/personas";
import { formatMs, formatUsd } from "@/lib/cost";
import type { LaneState } from "@/lib/race-state";
import type { Stamp as StampT } from "@/lib/stamps";
import { Stamp } from "./Stamp";

function Metric({ label, value, title, strong }: { label: string; value: string; title?: string; strong?: boolean }) {
  return (
    <div title={title} className="rounded-md bg-[#0b111e] px-2 py-1.5">
      <div className="font-mono text-[9px] uppercase tracking-[0.18em] text-muted">{label}</div>
      <div className={`font-mono text-[13px] tabular-nums ${strong ? "text-gold" : "text-ink"}`}>{value}</div>
    </div>
  );
}

export function LaneCard({ lane, stamps, checksJson }: { lane: LaneState; stamps: StampT[]; checksJson: boolean }) {
  const p = PERSONAS[lane.lane];
  const textRef = useRef<HTMLPreElement>(null);
  useEffect(() => {
    const el = textRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [lane.text]);

  return (
    <article className="group relative flex flex-col overflow-hidden rounded-2xl border border-line bg-panel">
      <div
        className="h-1.5 w-full"
        style={{ background: `linear-gradient(90deg, ${p.livery.primary}, ${p.livery.accent} 60%, ${p.livery.secondary})` }}
      />
      <div className="flex items-start justify-between gap-3 p-4 pb-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span
              className="grid h-7 min-w-7 place-items-center rounded-md px-1 font-mono text-xs font-bold"
              style={{ background: p.livery.primary, color: p.livery.secondary }}
            >
              {p.number}
            </span>
            <h3 className="truncate font-display text-base font-semibold text-ink">{p.name}</h3>
          </div>
          <p className="mt-1 text-[12px] text-muted">
            {p.company} · <span className="text-ink/80">{p.team}</span>
          </p>
          <p className="mt-0.5 text-[12px] italic text-gold/90">“{p.tagline}”</p>
        </div>
        <div className="flex max-w-[45%] flex-wrap justify-end gap-1">
          {stamps.map((s, i) => (
            <Stamp key={s.kind} stamp={s} delay={i * 0.12} />
          ))}
        </div>
      </div>

      <div className="grid grid-cols-4 gap-1.5 px-4">
        <Metric label="TTFT" value={formatMs(lane.ttftMs)} title="Time to first token: the lights-out reaction" />
        <Metric label="Total" value={formatMs(lane.totalMs)} title="Wall clock on the server, request to final metadata" />
        <Metric label="Bedrock" value={formatMs(lane.bedrockLatencyMs)} title="metrics.latencyMs reported by Bedrock" />
        <Metric label="Tokens" value={lane.usage ? `${lane.usage.inputTokens}/${lane.usage.outputTokens}` : "—"} title="Input / output tokens (reasoning counts as output)" />
        <Metric label="Sticker" value={formatUsd(lane.stickerCost)} title="Tokens × list price (prices.json)" />
        <Metric
          label="True cost"
          value={formatUsd(lane.trueCost)}
          strong
          title="Sticker + retries + failed tool turns + guardrail blocks. Tier 0 has none yet, so it equals sticker."
        />
        <Metric
          label="JSON"
          value={!checksJson ? "n/a" : lane.json ? (lane.json.valid ? (lane.json.fenced ? "✓ fenced" : "✓ valid") : `✗ ${lane.json.reason}`) : "…"}
          title="Extraction lanes must return exactly one JSON object"
        />
        <Metric label="Stop" value={lane.stopReason ?? (lane.status === "error" ? "error" : "—")} />
      </div>

      <pre
        ref={textRef}
        className="m-4 mt-3 h-40 overflow-auto whitespace-pre-wrap rounded-lg border border-line bg-[#070a13] p-3 font-mono text-[11.5px] leading-relaxed text-ink/90"
      >
        {lane.status === "error" ? (
          <span className="text-[#FF8A8A]">
            {lane.errorCode}: {lane.errorMessage}
          </span>
        ) : lane.text ? (
          lane.text
        ) : lane.reasoningChars ? (
          <span className="text-muted">thinking… ({lane.reasoningChars} chars of reasoning)</span>
        ) : lane.status === "waiting" ? (
          <span className="text-muted">on the grid, waiting for the first token…</span>
        ) : (
          <span className="text-muted">{p.bio}</span>
        )}
      </pre>
    </article>
  );
}
