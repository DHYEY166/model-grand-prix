import type { LaneId } from "@/config/models.config";
import { QUERY_TYPES, type QueryType } from "@/config/query-types";
import { stickerCost, trueCost } from "./cost";
import { checkJson, type JsonCheck } from "./json-check";
import type { RaceEvent, Usage } from "./race-events";

export type LaneStatus = "grid" | "waiting" | "running" | "done" | "error";

export interface LaneState {
  lane: LaneId;
  modelId: string;
  status: LaneStatus;
  text: string;
  reasoningChars: number;
  ttftMs: number | null;
  totalMs: number | null;
  bedrockLatencyMs: number | null;
  usage: Usage | null;
  stopReason: string | null;
  stickerCost: number | null;
  trueCost: number | null;
  json: JsonCheck | null;
  errorCode: string | null;
  errorMessage: string | null;
  /** 0..1 around the lap. */
  progress: number;
  lastMs: number;
}

export interface RaceState {
  phase: "idle" | "lights" | "racing" | "finished" | "failed";
  raceId: string | null;
  queryType: QueryType;
  region: string | null;
  maxTokens: number | null;
  lanes: LaneState[];
  clockMs: number;
  events: RaceEvent[];
  error: string | null;
}

export function initialRace(queryType: QueryType, lanes: { lane: LaneId; modelId: string }[]): RaceState {
  return {
    phase: "idle",
    raceId: null,
    queryType,
    region: null,
    maxTokens: null,
    lanes: lanes.map((l) => blankLane(l.lane, l.modelId)),
    clockMs: 0,
    events: [],
    error: null,
  };
}

function blankLane(lane: LaneId, modelId: string): LaneState {
  return {
    lane,
    modelId,
    status: "grid",
    text: "",
    reasoningChars: 0,
    ttftMs: null,
    totalMs: null,
    bedrockLatencyMs: null,
    usage: null,
    stopReason: null,
    stickerCost: null,
    trueCost: null,
    json: null,
    errorCode: null,
    errorMessage: null,
    progress: 0,
    lastMs: 0,
  };
}

/** ~4 chars per token is plenty for drawing progress; real counts come at the finish. */
function estimateProgress(l: LaneState, queryType: QueryType): number {
  const expected = QUERY_TYPES[queryType].expectedOutputTokens;
  const est = l.text.length / 4 + l.reasoningChars / 8;
  return Math.min(0.94, est / expected);
}

export type RaceAction =
  | { type: "reset"; queryType: QueryType; lanes: { lane: LaneId; modelId: string }[] }
  | { type: "lights" }
  | { type: "event"; event: RaceEvent }
  | { type: "fail"; message: string };

export function raceReducer(state: RaceState, action: RaceAction): RaceState {
  switch (action.type) {
    case "reset":
      return initialRace(action.queryType, action.lanes);
    case "lights":
      return { ...state, phase: "lights", error: null };
    case "fail":
      return { ...state, phase: "failed", error: action.message };
    case "event":
      return applyEvent(state, action.event);
  }
}

function patchLane(state: RaceState, lane: LaneId, fn: (l: LaneState) => LaneState): LaneState[] {
  return state.lanes.map((l) => (l.lane === lane ? fn(l) : l));
}

export function applyEvent(state: RaceState, e: RaceEvent): RaceState {
  const base: RaceState = { ...state, events: [...state.events, e], clockMs: Math.max(state.clockMs, e.ms) };
  switch (e.t) {
    case "race_start":
      return {
        ...base,
        phase: "racing",
        raceId: e.raceId,
        queryType: e.queryType,
        region: e.region,
        maxTokens: e.maxTokens,
        lanes: e.lanes.map((l) => ({ ...blankLane(l.lane, l.modelId), status: "waiting" })),
      };
    case "lane_start":
      return base;
    case "first_token":
      return { ...base, lanes: patchLane(base, e.lane, (l) => ({ ...l, status: "running", ttftMs: l.ttftMs ?? e.ms })) };
    case "delta":
      return {
        ...base,
        lanes: patchLane(base, e.lane, (l) => {
          const next = { ...l, status: "running" as const, text: l.text + e.text, lastMs: e.ms, ttftMs: l.ttftMs ?? e.ms };
          return { ...next, progress: estimateProgress(next, base.queryType) };
        }),
      };
    case "reasoning":
      return {
        ...base,
        lanes: patchLane(base, e.lane, (l) => {
          const next = { ...l, reasoningChars: l.reasoningChars + e.chars, lastMs: e.ms };
          return { ...next, progress: estimateProgress(next, base.queryType) };
        }),
      };
    case "lane_done":
      return {
        ...base,
        lanes: patchLane(base, e.lane, (l) => {
          const sticker = stickerCost(l.modelId, e.usage);
          return {
            ...l,
            status: "done",
            totalMs: e.ms,
            bedrockLatencyMs: e.bedrockLatencyMs,
            usage: e.usage,
            stopReason: e.stopReason,
            stickerCost: sticker,
            trueCost: sticker == null ? null : trueCost({ sticker, retries: 0, failedToolTurns: 0, guardrailBlocked: 0 }),
            json: QUERY_TYPES[base.queryType].checksJson ? checkJson(l.text) : null,
            progress: 1,
          };
        }),
      };
    case "lane_error":
      return {
        ...base,
        lanes: patchLane(base, e.lane, (l) => ({ ...l, status: "error", errorCode: e.code, errorMessage: e.message, totalMs: e.ms })),
      };
    case "race_end":
      return { ...base, phase: "finished" };
  }
}
