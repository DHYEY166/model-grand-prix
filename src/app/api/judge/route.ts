import { ConverseCommand } from "@aws-sdk/client-bedrock-runtime";
import { z } from "zod";
import { JUDGE_MODEL_ID } from "@/config/models.config";
import { errorMessage, getBedrock, preflightCredentials } from "@/lib/bedrock";

export const maxDuration = 60;

const Body = z.object({
  prompt: z.string().min(1).max(12000),
  answers: z.array(z.object({ id: z.string().max(2), text: z.string().max(6000) })).min(1).max(6),
});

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

  const answers = body.answers.map((a) => `### Answer ${a.id}\n${a.text.slice(0, 3000)}`).join("\n\n");
  const t0 = performance.now();
  try {
    const res = await getBedrock().send(
      new ConverseCommand({
        modelId: JUDGE_MODEL_ID,
        system: [
          {
            text: 'You are a strict, impartial grader. Score each anonymous answer for correctness and faithfulness to the task from 0 to 10 (10 = fully correct, no invented facts). Ignore style and length. Reply with ONLY JSON: {"scores":[{"id":"A","correctness":7,"reason":"max 15 words"}]}',
          },
        ],
        messages: [{ role: "user", content: [{ text: `TASK:\n${body.prompt.slice(0, 6000)}\n\n${answers}` }] }],
        inferenceConfig: { maxTokens: 900, temperature: 0 },
      }),
      { abortSignal: AbortSignal.timeout(45_000) },
    );
    const blocks = res.output?.message?.content ?? [];
    const text = [...blocks].reverse().find((b) => "text" in b && b.text)?.text ?? "";
    const m = text.match(/\{[\s\S]*\}/);
    const parsed = z
      .object({ scores: z.array(z.object({ id: z.string(), correctness: z.coerce.number().min(0).max(10), reason: z.string().default("") })) })
      .parse(JSON.parse(m ? m[0] : "null"));
    return Response.json({
      scores: parsed.scores,
      usage: { inputTokens: res.usage?.inputTokens ?? 0, outputTokens: res.usage?.outputTokens ?? 0, totalTokens: res.usage?.totalTokens ?? 0 },
      ms: Math.round(performance.now() - t0),
    });
  } catch (err) {
    return Response.json({ error: "judge_unavailable", message: errorMessage(err) }, { status: 502 });
  }
}
