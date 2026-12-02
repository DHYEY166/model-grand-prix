import { PERSONAS } from "@/config/personas";
import type { LaneId } from "@/config/models.config";
import type { LaneState } from "./race-state";
import type { Usage } from "./race-events";

export interface Repair {
  status: "running" | "done" | "failed";
  ms: number | null;
  usage: Usage | null;
  cost: number | null;
  text: string | null;
  valid: boolean | null;
  sample?: boolean;
}
export interface JudgeScore {
  correctness: number;
  reason: string;
}
export interface JudgeState {
  status: "idle" | "running" | "done" | "unavailable";
  scores: Partial<Record<LaneId, JudgeScore>>;
  usage: Usage | null;
  cost: number | null;
  sample?: boolean;
  message?: string;
}
export const EMPTY_JUDGE: JudgeState = { status: "idle", scores: {}, usage: null, cost: null };

export interface PostFixture {
  sample: true;
  repairs: Partial<Record<LaneId, Omit<Repair, "status" | "sample"> & { status?: Repair["status"] }>>;
  judge: { scores: Partial<Record<LaneId, JudgeScore>>; usage: Usage; cost: number };
}

export interface VerdictRow {
  lane: LaneId;
  trueCost: number;
  latencyMs: number;
  correctness: number | null;
  composite: number;
}
export interface Verdict {
  rows: VerdictRow[];
  winner: VerdictRow | null;
  why: string;
  usedJudge: boolean;
}

/** composite = 0.6 correctness + 0.2 cost + 0.2 latency (each normalized 0..1). */
export function computeVerdict(lanes: LaneState[], repairs: Partial<Record<LaneId, Repair>>, judge: JudgeState): Verdict {
  const done = lanes.filter((l) => l.status === "done" && l.stickerCost != null && l.totalMs != null);
  const rows = done.map((l) => {
    const r = repairs[l.lane];
    return {
      lane: l.lane,
      trueCost: l.stickerCost! + (r?.cost ?? 0),
      latencyMs: l.totalMs! + (r?.ms ?? 0),
      correctness: judge.status === "done" ? (judge.scores[l.lane]?.correctness ?? null) : null,
      composite: 0,
    };
  });
  if (!rows.length) return { rows, winner: null, why: "", usedJudge: false };
  const usedJudge = rows.some((r) => r.correctness != null);
  const minCost = Math.min(...rows.map((r) => r.trueCost)) || 1e-9;
  const minLat = Math.min(...rows.map((r) => r.latencyMs)) || 1;
  for (const r of rows) {
    const c = minCost / (r.trueCost || minCost);
    const t = minLat / r.latencyMs;
    r.composite = usedJudge ? 0.6 * ((r.correctness ?? 0) / 10) + 0.2 * c + 0.2 * t : 0.5 * c + 0.5 * t;
  }
  const winner = [...rows].sort((a, b) => b.composite - a.composite)[0];
  const p = PERSONAS[winner.lane].name;
  const why = usedJudge
    ? `${p}: correctness ${winner.correctness ?? "n/a"}/10, true cost $${winner.trueCost.toFixed(5)}, ${(winner.latencyMs / 1000).toFixed(2)}s (0.6 correctness + 0.2 cost + 0.2 latency).`
    : `${p}: best cost/latency mix, $${winner.trueCost.toFixed(5)}, ${(winner.latencyMs / 1000).toFixed(2)}s. Judge unavailable, so correctness was not scored.`;
  return { rows, winner, why, usedJudge };
}
