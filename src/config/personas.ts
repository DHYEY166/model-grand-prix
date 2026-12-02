import type { LaneId } from "./models.config";

/**
 * Car personas. Every line is grounded in public facts about the company and
 * the model (family, size, price tier, open vs closed weights, context window,
 * documented defaults). No logos, wordmarks, or official team/event marks.
 * Colors are loosely inspired, not brand assets.
 */
export interface Persona {
  name: string;
  short: string;
  company: string;
  team: string;
  number: number;
  tagline: string;
  bio: string;
  facts: string[];
  livery: { primary: string; secondary: string; accent: string };
}

export const PERSONAS: Record<LaneId, Persona> = {
  sonnet: {
    name: "Claude Sonnet 5.5",
    short: "SONNET",
    company: "Anthropic",
    team: "Constitutional Works",
    number: 1,
    tagline: "Leaves late, finishes clean.",
    bio: "The careful lead car. Built for hard reasoning and long context, with adaptive thinking on by default, so it often sits on the grid a moment longer while it plans the whole lap.",
    facts: ["Adaptive thinking on by default", "1M context", "~20x Haiku's token price"],
    livery: { primary: "#E07A4F", secondary: "#F4E9D8", accent: "#FFB38A" },
  },
  haiku: {
    name: "Claude Haiku 5.5",
    short: "HAIKU",
    company: "Anthropic",
    team: "Constitutional Works · Junior",
    number: 55,
    tagline: "Box box, I'm already done.",
    bio: "Same family, same 1M context, a much smaller bill. The light, cheap sibling that is quick off the line and often posts the time while the lead car is still thinking.",
    facts: ["Fastest of the 5.5 family", "Thinking can be switched off", "1M context"],
    livery: { primary: "#F2C14E", secondary: "#2A2418", accent: "#FFE08A" },
  },
  nova: {
    name: "Nova 2 Lite",
    short: "NOVA",
    company: "Amazon",
    team: "Home Team",
    number: 2,
    tagline: "Racing on the home circuit.",
    bio: "Amazon's own cost-efficient model, running in its own house. Multimodal (text, image, video) with reasoning off until you turn it on, so it skips the warm-up lap.",
    facts: ["Reasoning off by default", "Multimodal", "1M context"],
    livery: { primary: "#1B3A6B", secondary: "#FF9F43", accent: "#5FA8FF" },
  },
  gptoss: {
    name: "gpt-oss-120b",
    short: "GPT-OSS",
    company: "OpenAI",
    team: "Open-Weights Privateer",
    number: 120,
    tagline: "Published the setup sheet.",
    bio: "OpenAI's 120B open-weight model. The independent entry that hands out its own blueprints. Reasoning is on by default and those tokens are billed as output, so it talks to itself on the straights.",
    facts: ["Open weights", "Reasoning on by default", "128K context, in-region only"],
    livery: { primary: "#7B5CFF", secondary: "#C9CED6", accent: "#B7A6FF" },
  },
  mistral: {
    name: "Mistral Large 3",
    short: "MISTRAL",
    company: "Mistral AI",
    team: "The French Works Entry",
    number: 3,
    tagline: "Bench driver, ready to swap in.",
    bio: "Mistral AI's 675B model, strong on coding and multilingual work, 256K context. Sits on the bench in case a lane model is retired.",
    facts: ["675B parameters", "256K context", "Structured outputs"],
    livery: { primary: "#2F5FD0", secondary: "#F5F5F5", accent: "#C8504F" },
  },
  maverick: {
    name: "Llama 4 Maverick 17B",
    short: "MAVERICK",
    company: "Meta",
    team: "The Open Herd",
    number: 4,
    tagline: "128 experts, one steering wheel.",
    bio: "Meta's open-weight mixture of experts: 17B active parameters, 128 experts, 1M context, multimodal. Legacy lifecycle, and it cannot use tools while streaming.",
    facts: ["17B active / 128 experts", "1M context", "Legacy lifecycle"],
    livery: { primary: "#C9A27A", secondary: "#3A4556", accent: "#E8CBA8" },
  },
};
