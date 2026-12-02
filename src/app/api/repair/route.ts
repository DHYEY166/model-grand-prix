import { ConverseCommand } from "@aws-sdk/client-bedrock-runtime";
import { z } from "zod";
import { laneById } from "@/config/models.config";
import { QUERY_TYPES } from "@/config/query-types";
import { errorMessage, getBedrock, preflightCredentials } from "@/lib/bedrock";

export const maxDuration = 60;

const Body = z.object({
  prompt: z.string().min(1).max(12000),
  lane: z.enum(["sonnet", "haiku", "nova", "gptoss", "mistral", "maverick"]),
  badText: z.string().max(8000),
});

/** Schema-repair pit stop: one retry asking the same model for valid JSON only. */
export async function POST(req: Request) {
  const code = process.env.DEMO_ACCESS_CODE;
  if (code && req.headers.get("x-demo-code") !== code) return Response.json({ error: "access_code_required" }, { status: 401 });
  let body: z.infer<typeof Body>;
  try {
    body = Body.parse(await req.json());
  } catch {
    return Response.json({ error: "bad_request" }, { status: 400 });
  }
  const pre = await preflightCredentials();
  if (!pre.ok) return Response.json({ error: "no_aws_credentials", message: pre.message }, { status: 503 });
  const lane = laneById(body.lane)!;
  const t0 = performance.now();
  try {
    const res = await getBedrock().send(
      new ConverseCommand({
        modelId: lane.modelId,
        system: [{ text: QUERY_TYPES.extraction.system }],
        messages: [
          { role: "user", content: [{ text: body.prompt }] },
          { role: "assistant", content: [{ text: body.badText || "(empty)" }] },
          { role: "user", content: [{ text: "That was not a single valid JSON object. Return ONLY the corrected, valid JSON object. No prose, no code fences." }] },
        ],
        inferenceConfig: { maxTokens: QUERY_TYPES.extraction.maxTokens },
      }),
      { abortSignal: AbortSignal.timeout(45_000) },
    );
    const blocks = res.output?.message?.content ?? [];
    const text = [...blocks].reverse().find((b) => "text" in b && b.text)?.text ?? "";
    return Response.json({
      text,
      usage: { inputTokens: res.usage?.inputTokens ?? 0, outputTokens: res.usage?.outputTokens ?? 0, totalTokens: res.usage?.totalTokens ?? 0 },
      ms: Math.round(performance.now() - t0),
    });
  } catch (err) {
    return Response.json({ error: "repair_failed", message: errorMessage(err) }, { status: 502 });
  }
}
