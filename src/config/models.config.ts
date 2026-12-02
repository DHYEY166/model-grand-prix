import prices from "./prices.json";

/**
 * The race lineup. Model IDs were read from each model's Bedrock model card
 * (Programmatic Access table) on 2026-12-01. Swap a lane by editing this file:
 * the bench entries below are ready to drop in if a model is retired.
 */
export type LaneId = "sonnet" | "haiku" | "nova" | "gptoss" | "mistral" | "maverick";

export interface LaneModel {
  id: LaneId;
  modelId: string;
  /**
   * Optional per-model request fields passed as additionalModelRequestFields.
   * Left empty on purpose: the exact effort / reasoning switches for these
   * models are not verified yet, and an unknown field fails the whole call.
   * Run the probe, then fill these in (see README "Fair race settings").
   */
  additionalModelRequestFields?: Record<string, unknown>;
}

// Live lineup for this account (2026-12-01 smoke test: Nova 2 Lite and
// gpt-oss-120b answered; Claude 5.5 returned AccessDenied "not available for
// this account"). Llama 4 Maverick and Mistral Large 3 fill the grid.
export const RACE_LANES: LaneModel[] = [
  { id: "nova", modelId: "us.amazon.nova-2-lite-v1:0" },
  { id: "gptoss", modelId: "openai.gpt-oss-120b-1:0" },
  { id: "maverick", modelId: "us.meta.llama4-maverick-17b-instruct-v1:0" },
  { id: "mistral", modelId: "mistral.mistral-large-3-675b-instruct" },
];

/** Did not qualify on this account (AccessDenied). Re-enable when access is granted. */
export const BENCH_LANES: LaneModel[] = [
  { id: "sonnet", modelId: "us.anthropic.claude-sonnet-5-5" },
  { id: "haiku", modelId: "us.anthropic.claude-haiku-5-5" },
];

/** Model used for Tier 1 judge and commentary calls. */
export const JUDGE_MODEL_ID = "us.amazon.nova-2-lite-v1:0";

export const ALL_LANES: LaneModel[] = [...RACE_LANES, ...BENCH_LANES];

export function laneById(id: string): LaneModel | undefined {
  return ALL_LANES.find((l) => l.id === id);
}

export interface Price {
  input: number;
  output: number;
}

export function priceFor(modelId: string): Price | undefined {
  return (prices.models as Record<string, Price>)[modelId];
}

export const PRICE_SOURCE = {
  source: prices.source,
  retrievedAt: prices.retrieved_at,
  note: prices.note,
};
