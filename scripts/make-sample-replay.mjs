// Builds src/fixtures/replays/sample-chargeback.json: a SYNTHETIC replay so the
// demo works with no AWS access. Timings and replies are authored, not recorded.
// Record a real one from the app ("Save replay") before demo day and drop it in
// src/fixtures/replays/.
import { readFileSync, writeFileSync } from "node:fs";

const presets = JSON.parse(readFileSync(new URL("../src/config/presets.json", import.meta.url)));
const preset = presets.find((p) => p.id === "chargeback");

const base = {
  cardholder_name: "Priya Raman",
  merchant: "NorthPeak Outfitters",
  amount: 184.5,
  currency: "USD",
  transaction_date: "2026-11-03",
  dispute_reason: "not_received",
  evidence_mentioned: ["tracking shows delivered", "two emails to merchant", "screenshots"],
  customer_wants: "refund",
  urgency: "high",
};

const lanes = [
  { lane: "nova", modelId: "us.amazon.nova-2-lite-v1:0", ttft: 610, total: 2460, bedrock: 2350, inTok: 398, outTok: 181, reasoning: 0,
    text: "```json\n" + JSON.stringify(base, null, 2) + "\n```" },
  { lane: "gptoss", modelId: "openai.gpt-oss-120b-1:0", ttft: 1020, total: 3610, bedrock: 3480, inTok: 431, outTok: 702, reasoning: 1900,
    text: JSON.stringify({ ...base, evidence_mentioned: [...base.evidence_mentioned, "possible duplicate pending charge"] }, null, 2) },
  { lane: "maverick", modelId: "us.meta.llama4-maverick-17b-instruct-v1:0", ttft: 430, total: 1940, bedrock: 1850, inTok: 405, outTok: 176, reasoning: 0,
    text: JSON.stringify(base, null, 2) },
  { lane: "mistral", modelId: "mistral.mistral-large-3-675b-instruct", ttft: 720, total: 2980, bedrock: 2870, inTok: 410, outTok: 205, reasoning: 0,
    text: "Here is the extracted data:\n" + JSON.stringify({ ...base, urgency: "medium" }, null, 2) },
];

const events = [];
events.push({ t: "race_start", ms: 0, raceId: "sample-chargeback", queryType: "extraction", region: "us-east-1",
  lanes: lanes.map(({ lane, modelId }) => ({ lane, modelId })), maxTokens: 1200 });
for (const l of lanes) {
  events.push({ t: "lane_start", ms: 2 + lanes.indexOf(l), lane: l.lane });
  if (l.reasoning) {
    const steps = 6;
    for (let i = 0; i < steps; i++) events.push({ t: "reasoning", ms: Math.round(250 + ((l.ttft - 300) * i) / steps), lane: l.lane, chars: Math.round(l.reasoning / steps) });
  }
  events.push({ t: "first_token", ms: l.ttft, lane: l.lane });
  const chunks = l.text.match(/[\s\S]{1,14}/g);
  const span = l.total - l.ttft - 120;
  chunks.forEach((c, i) => events.push({ t: "delta", ms: Math.round(l.ttft + (span * i) / chunks.length), lane: l.lane, text: c }));
  events.push({ t: "lane_done", ms: l.total, lane: l.lane, stopReason: "end_turn",
    usage: { inputTokens: l.inTok, outputTokens: l.outTok, totalTokens: l.inTok + l.outTok }, bedrockLatencyMs: l.bedrock });
}
events.sort((a, b) => a.ms - b.ms);
events.push({ t: "race_end", ms: Math.max(...lanes.map((l) => l.total)) + 5 });

const file = { version: 1, label: "Sample race · chargeback email (synthetic)", synthetic: true, recordedAt: "2026-12-01",
  prompt: preset.prompt, queryType: "extraction", events,
  post: {
    sample: true,
    repairs: { mistral: { ms: 2310, usage: { inputTokens: 612, outputTokens: 188, totalTokens: 800 }, cost: (612 * 0.5 + 188 * 1.5) / 1e6, text: JSON.stringify({ ...base, urgency: "medium" }), valid: true } },
    judge: {
      usage: { inputTokens: 1750, outputTokens: 190, totalTokens: 1940 }, cost: (1750 * 0.33 + 190 * 2.75) / 1e6,
      scores: {
        nova: { correctness: 8, reason: "All fields right; urgency high is sensible." },
        gptoss: { correctness: 10, reason: "Also caught the possible duplicate charge." },
        maverick: { correctness: 8, reason: "Correct core fields, missed duplicate charge." },
        mistral: { correctness: 6, reason: "Urgency downgraded to medium despite travel deadline." },
      },
    },
  } };
writeFileSync(new URL("../src/fixtures/replays/sample-chargeback.json", import.meta.url), JSON.stringify(file, null, 1) + "\n");
console.log(`wrote ${events.length} events`);
