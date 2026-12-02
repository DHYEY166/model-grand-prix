import { ConverseStreamCommand } from "@aws-sdk/client-bedrock-runtime";
import { z } from "zod";
import { RACE_LANES, laneById, type LaneId } from "@/config/models.config";
import { QUERY_TYPES } from "@/config/query-types";
import { bedrockRegion, errorCode, errorMessage, getBedrock, preflightCredentials } from "@/lib/bedrock";
import type { RaceEvent } from "@/lib/race-events";

// Node.js runtime is the default (Cache Components does not allow a `runtime` export).
export const maxDuration = 120;

const LANE_IDS = ["sonnet", "haiku", "nova", "gptoss", "mistral", "maverick"] as const;

const Body = z.object({
  prompt: z.string().trim().min(1, "prompt is empty").max(12_000, "prompt is too long (12k chars max)"),
  queryType: z.enum(["reasoning", "extraction", "code", "creative"]),
  lanes: z.array(z.enum(LANE_IDS)).min(1).max(4).optional(),
});

function jsonError(status: number, error: string, message: string) {
  return Response.json({ error, message }, { status });
}

export async function POST(req: Request) {
  const accessCode = process.env.DEMO_ACCESS_CODE;
  if (accessCode && req.headers.get("x-demo-code") !== accessCode) {
    return jsonError(401, "access_code_required", "This deployment needs the demo access code.");
  }

  let body: z.infer<typeof Body>;
  try {
    body = Body.parse(await req.json());
  } catch (err) {
    const msg = err instanceof z.ZodError ? err.issues.map((i) => i.message).join("; ") : "invalid JSON body";
    return jsonError(400, "bad_request", msg);
  }

  const pre = await preflightCredentials();
  if (!pre.ok) return jsonError(503, "no_aws_credentials", pre.message);

  const qt = QUERY_TYPES[body.queryType];
  const cap = Number(process.env.MAX_TOKENS_CAP) || 2048;
  const maxTokens = Math.min(qt.maxTokens, cap);
  const laneIds: LaneId[] = body.lanes ?? RACE_LANES.map((l) => l.id);
  const lanes = laneIds.map((id) => laneById(id)!).filter(Boolean);

  const encoder = new TextEncoder();
  const t0 = performance.now();
  const now = () => Math.round(performance.now() - t0);
  const abort = new AbortController();
  req.signal.addEventListener("abort", () => abort.abort());

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;
      const send = (e: RaceEvent) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(e)}\n\n`));
        } catch {
          closed = true;
        }
      };
      // SSE comment heartbeat so slow reasoning lanes do not look idle.
      const heartbeat = setInterval(() => {
        if (!closed) controller.enqueue(encoder.encode(`: ping ${now()}\n\n`));
      }, 10_000);

      send({
        t: "race_start",
        ms: 0,
        raceId: crypto.randomUUID(),
        queryType: body.queryType,
        region: bedrockRegion(),
        lanes: lanes.map((l) => ({ lane: l.id, modelId: l.modelId })),
        maxTokens,
      });

      const client = getBedrock();

      await Promise.all(
        lanes.map(async (lane) => {
          send({ t: "lane_start", ms: now(), lane: lane.id });
          let sawText = false;
          let stopReason = "unknown";
          try {
            const res = await client.send(
              new ConverseStreamCommand({
                modelId: lane.modelId,
                system: [{ text: qt.system }],
                messages: [{ role: "user", content: [{ text: body.prompt }] }],
                inferenceConfig: { maxTokens },
                ...(lane.additionalModelRequestFields
                  ? { additionalModelRequestFields: lane.additionalModelRequestFields as never }
                  : {}),
              }),
              { abortSignal: abort.signal },
            );
            for await (const ev of res.stream ?? []) {
              if (ev.contentBlockDelta?.delta) {
                const d = ev.contentBlockDelta.delta;
                if ("text" in d && typeof d.text === "string" && d.text.length) {
                  if (!sawText) {
                    sawText = true;
                    send({ t: "first_token", ms: now(), lane: lane.id });
                  }
                  send({ t: "delta", ms: now(), lane: lane.id, text: d.text });
                } else if (d.reasoningContent && "text" in d.reasoningContent && d.reasoningContent.text) {
                  send({ t: "reasoning", ms: now(), lane: lane.id, chars: d.reasoningContent.text.length });
                }
              } else if (ev.messageStop) {
                stopReason = ev.messageStop.stopReason ?? stopReason;
              } else if (ev.metadata) {
                const u = ev.metadata.usage;
                send({
                  t: "lane_done",
                  ms: now(),
                  lane: lane.id,
                  stopReason,
                  usage: {
                    inputTokens: u?.inputTokens ?? 0,
                    outputTokens: u?.outputTokens ?? 0,
                    totalTokens: u?.totalTokens ?? 0,
                  },
                  bedrockLatencyMs: ev.metadata.metrics?.latencyMs ?? null,
                });
              } else {
                const exc =
                  ev.throttlingException ??
                  ev.validationException ??
                  ev.modelStreamErrorException ??
                  ev.serviceUnavailableException ??
                  ev.internalServerException;
                if (exc) throw exc;
              }
            }
          } catch (err) {
            if (abort.signal.aborted) return;
            send({ t: "lane_error", ms: now(), lane: lane.id, code: errorCode(err), message: errorMessage(err) });
          }
        }),
      );

      clearInterval(heartbeat);
      send({ t: "race_end", ms: now() });
      closed = true;
      try {
        controller.close();
      } catch {
        /* already closed by the client */
      }
    },
    cancel() {
      abort.abort();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
