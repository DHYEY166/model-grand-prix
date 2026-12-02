/**
 * Query types are prompt templates. Every racing lane gets the same system
 * prompt and the same maxTokens for a given type (fair race rule).
 * JSON tasks use a prompt-level instruction because Nova 2 Lite and
 * gpt-oss-120b do not list native structured outputs.
 */
export type QueryType = "reasoning" | "extraction" | "code" | "creative";

export interface QueryTypeDef {
  id: QueryType;
  label: string;
  hint: string;
  system: string;
  /** Rough output size used only to draw progress around the lap. */
  expectedOutputTokens: number;
  maxTokens: number;
  checksJson: boolean;
}

export const QUERY_TYPES: Record<QueryType, QueryTypeDef> = {
  reasoning: {
    id: "reasoning",
    label: "Reasoning",
    hint: "Multi-step thinking with a short final answer",
    system:
      "You are a precise analyst. Work through the problem, then give a short final answer with a one-paragraph justification. Keep the whole reply under 200 words.",
    expectedOutputTokens: 450,
    maxTokens: 1500,
    checksJson: false,
  },
  extraction: {
    id: "extraction",
    label: "Extraction → JSON",
    hint: "Pull facts into a strict JSON object",
    system:
      "You extract facts from messy text. Reply with exactly one JSON object and nothing else: no prose, no markdown, no code fences. Use null for anything not stated. Never invent values.",
    expectedOutputTokens: 260,
    maxTokens: 1200,
    checksJson: true,
  },
  code: {
    id: "code",
    label: "Code",
    hint: "Write a small, correct function",
    system:
      "You are a senior engineer. Reply with one short, correct code block and at most two sentences of explanation. No tests unless asked.",
    expectedOutputTokens: 420,
    maxTokens: 1500,
    checksJson: false,
  },
  creative: {
    id: "creative",
    label: "Creative",
    hint: "Short, witty writing",
    system: "You are a witty writer. Be brief, vivid, and under 120 words.",
    expectedOutputTokens: 180,
    maxTokens: 800,
    checksJson: false,
  },
};

export const QUERY_TYPE_LIST = Object.values(QUERY_TYPES);
