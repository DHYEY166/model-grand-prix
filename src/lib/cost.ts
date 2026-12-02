import { priceFor } from "@/config/models.config";
import type { Usage } from "./race-events";

/** Sticker cost of one call: tokens times the per-1M list price. */
export function stickerCost(modelId: string, usage: Usage | null | undefined): number | null {
  const p = priceFor(modelId);
  if (!p || !usage) return null;
  return (usage.inputTokens * p.input + usage.outputTokens * p.output) / 1_000_000;
}

export interface TrueCostParts {
  sticker: number;
  retries: number; // Tier 1: schema-repair pit stops
  failedToolTurns: number; // Tier 2: tool-use test
  guardrailBlocked: number; // Tier 2: red-flagged calls
}

/**
 * True cost of a case = everything spent to get (or fail to get) an answer.
 * Tier 0 has no retries, tool turns or guardrail blocks yet, so it equals the
 * sticker cost. The parts exist now so later tiers only fill them in.
 */
export function trueCost(parts: TrueCostParts): number {
  return parts.sticker + parts.retries + parts.failedToolTurns + parts.guardrailBlocked;
}

export function formatUsd(v: number | null | undefined): string {
  if (v == null || Number.isNaN(v)) return "—";
  if (v === 0) return "$0";
  if (v < 0.0001) return `$${v.toFixed(6)}`;
  if (v < 0.01) return `$${v.toFixed(5)}`;
  return `$${v.toFixed(4)}`;
}

export function formatMs(v: number | null | undefined): string {
  if (v == null) return "—";
  if (v < 1000) return `${Math.round(v)}ms`;
  return `${(v / 1000).toFixed(2)}s`;
}
