import type { LaneId } from "@/config/models.config";
import type { QueryType } from "@/config/query-types";
import type { PostFixture } from "./post-race";

/**
 * One race = one POST /api/race = one SSE stream of lane-tagged events.
 * `ms` is milliseconds since the server started the race, from a monotonic
 * clock. Replays store exactly these events, so live and replay share a reducer.
 */
export interface Usage {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
}

export type RaceEvent =
  | {
      t: "race_start";
      ms: 0;
      raceId: string;
      queryType: QueryType;
      region: string;
      lanes: { lane: LaneId; modelId: string }[];
      maxTokens: number;
    }
  | { t: "lane_start"; ms: number; lane: LaneId }
  | { t: "first_token"; ms: number; lane: LaneId }
  | { t: "delta"; ms: number; lane: LaneId; text: string }
  | { t: "reasoning"; ms: number; lane: LaneId; chars: number }
  | {
      t: "lane_done";
      ms: number;
      lane: LaneId;
      stopReason: string;
      usage: Usage;
      bedrockLatencyMs: number | null;
    }
  | { t: "lane_error"; ms: number; lane: LaneId; code: string; message: string }
  | { t: "race_end"; ms: number };

export interface RaceRequest {
  prompt: string;
  queryType: QueryType;
  lanes?: LaneId[];
}

export interface ReplayFile {
  version: 1;
  label: string;
  /** true when timings and text were authored, not recorded from Bedrock. */
  synthetic: boolean;
  recordedAt: string;
  prompt: string;
  queryType: QueryType;
  events: RaceEvent[];
  /** Sample repair + judge results shown after the race (replay only). */
  post?: PostFixture;
}
