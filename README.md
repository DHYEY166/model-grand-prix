# Model Grand Prix

Race four Amazon Bedrock models on a night street circuit and pick the one you ship, based on real latency, tokens and cost.

**Live demo:** https://model-grand-prix.vercel.app (live races need the demo access code; Replay works without it)

[![Watch the demo](docs/demo-poster.png)](https://raw.githubusercontent.com/DHYEY166/model-grand-prix/main/docs/demo.mp4)

Demo video (live Amazon Bedrock run on the chargeback preset, then a look at the Workload tab and Replay mode): [docs/demo.mp4](https://raw.githubusercontent.com/DHYEY166/model-grand-prix/main/docs/demo.mp4)

![Replay mode](docs/replay.png)

## The problem
Every team asks "which model should we use?" Consoles and leaderboards show one answer on someone else's test. Model Grand Prix runs **your** prompt across several Bedrock models in parallel and shows time to first token, total latency, input/output tokens, sticker cost and **true cost** (sticker + schema-repair retries), plus JSON validity for extraction tasks. A blind judge scores correctness, and a verdict card names the model to ship. Bedrock Compare mode tells you which answer looks better; Grand Prix tells you which model to ship.

## What works today (Tier 0)
- **Single race**: one `POST /api/race` fans out 4 parallel `ConverseStream` calls and streams lane-tagged events back as SSE. Cars move as tokens arrive; reasoning deltas (`reasoningContent`, e.g. gpt-oss) are counted separately from answer text.
- Night-circuit SVG track, five-light start, timing tower, per-car persona cards (grounded in public model facts, no logos or official marks).
- Query types: reasoning, extraction → JSON, code, creative. Presets include a chargeback email.
- **Blind judge**: after the race, Nova 2 Lite (non-streaming Converse) scores each final answer 0-10 for correctness. Answers are anonymized (A/B/C/D) and shuffled. Output is parsed defensively; on failure the UI shows "judge unavailable". Judge tokens and cost appear on a "Judging cost" line.
- **Winner = composite score**: 0.6 correctness + 0.2 cost + 0.2 latency (each normalized), so a slower but correct reasoning model can win. Without a judge it falls back to cost + latency and says so.
- **Schema-repair PIT STOP**: for extraction queries, a lane that returns invalid JSON gets one retry asking for valid JSON only. Retry tokens, cost and time are added to **true cost** and shown with a PIT STOP badge.
- **Verdict card**: "Ship: <model>" with one line on correctness, true cost and latency.
- Rule-based stamps: SPEED DEMON, FIRST PAST THE FLAG, CHEAPEST FINISHER, BIG SPENDER, CLEAN JSON / LOST THE JSON, THROTTLED, NO GARAGE PASS, DNF.
- **Replay mode** plays a race from `src/fixtures/replays/*.json`, so the demo runs with no AWS. The bundled sample is **synthetic** (authored timings, sample judge scores and a sample pit stop); after a live race, click **Save replay** and drop the file in that folder.
- `/api/whoami`: STS GetCallerIdentity health check (no account id returned).
- **Workload tab (Tier 1 scaffold)**: runs a 5-email chargeback suite through the same route and averages TTFT, latency, cost and JSON pass rate.

## Lineup (us-east-1)
| Car | Model ID | $ per 1M in / out |
|---|---|---|
| Nova 2 Lite (Home Team) | `us.amazon.nova-2-lite-v1:0` | 0.33 / 2.75 |
| gpt-oss-120b (Open-Weights Privateer) | `openai.gpt-oss-120b-1:0` | 0.15 / 0.60 |
| Llama 4 Maverick 17B (The Open Herd) | `us.meta.llama4-maverick-17b-instruct-v1:0` | 0.24 / 0.97 |
| Mistral Large 3 (French Works Entry) | `mistral.mistral-large-3-675b-instruct` | 0.50 / 1.50 |
| Claude Sonnet 5.5 / Haiku 5.5 | `us.anthropic.claude-*-5-5` | did not qualify on this account (AccessDenied) |

Prices: AWS Price List bulk files, us-east-1 Standard on-demand, retrieved 2026-12-01 (`src/config/prices.json`). Lineup lives in `src/config/models.config.ts`. The judge uses Nova 2 Lite.

## Tech stack
- Amazon Bedrock Runtime: `ConverseStream` (race) and `Converse` (judge, repair)
- AWS SDK for JavaScript v3, IAM least-privilege user or Vercel OIDC role
- Next.js 16 App Router (Node.js runtime), TypeScript, Tailwind CSS, Motion, SVG track
- Server-sent events for live lane streaming
- Vercel for hosting (`vercel.json`: region `iad1`, `maxDuration` 120)

## Demo flow (30 seconds)
1. Pick a preset (the chargeback email works well) and switch to **Live Bedrock**.
2. Press **LIGHTS OUT** and watch the cars move as tokens stream in.
3. Read the timing tower, judge scores, any PIT STOP badges, and the **Ship: <model>** verdict.
4. No AWS? Use **Replay** for a sample race.

## API routes
- `POST /api/race`: parallel ConverseStream per lane, streamed as SSE
- `POST /api/judge`: blind, shuffled 0-10 correctness scoring with Nova 2 Lite
- `POST /api/repair`: one schema-repair retry for invalid JSON
- `GET /api/whoami`: STS identity check (no account id returned)

## Architecture
Browser → `POST /api/race` (Next.js 16 route handler, Node.js) → Bedrock Runtime `ConverseStream` ×4 → SSE back to the browser. Credentials: Vercel OIDC role when `AWS_ROLE_ARN` is set, otherwise the AWS SDK default chain (`AWS_PROFILE`). One SDK attempt per lane so retries can't hide inside latency. No database, no stored keys. It runs on **your own AWS account**.

## Setup
1. **Don't use root.** Create a least-privilege IAM user (or IAM Identity Center user) for the CLI with Bedrock invoke permissions only, and never create root access keys.
2. In the Bedrock console (us-east-1) make sure the lineup models are available to your account.
3. Configure a profile: `aws configure --profile grandprix` (region `us-east-1`), or `aws sso login --profile <name>` for Identity Center.
4. Check: `AWS_PROFILE=grandprix ./scripts/check-models.sh` and `AWS_PROFILE=grandprix ./scripts/smoke.sh` (one tiny Converse call per model).

```bash
git clone https://github.com/DHYEY166/model-grand-prix.git
cd model-grand-prix
npm install
cp .env.example .env.local   # AWS_PROFILE=grandprix, AWS_REGION=us-east-1
npm run dev                  # http://localhost:3000
```

### Least-privilege permission policy (replace `<ACCOUNT_ID>`)
```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": ["bedrock:InvokeModel", "bedrock:InvokeModelWithResponseStream"],
      "Resource": [
        "arn:aws:bedrock:us-east-1:<ACCOUNT_ID>:inference-profile/us.amazon.nova-2-lite-v1:0",
        "arn:aws:bedrock:us-east-1:<ACCOUNT_ID>:inference-profile/us.meta.llama4-maverick-17b-instruct-v1:0",
        "arn:aws:bedrock:*::foundation-model/amazon.nova-2-lite-v1:0",
        "arn:aws:bedrock:*::foundation-model/meta.llama4-maverick-17b-instruct-v1:0",
        "arn:aws:bedrock:us-east-1::foundation-model/openai.gpt-oss-120b-1:0",
        "arn:aws:bedrock:us-east-1::foundation-model/mistral.mistral-large-3-675b-instruct"
      ]
    }
  ]
}
```

### Vercel (deployed: https://model-grand-prix.vercel.app)
Recommended: Vercel OIDC → IAM role (no keys). Create an IAM OIDC provider `https://oidc.vercel.com/<team_slug>` with audience `https://vercel.com/<team_slug>`, a role trusting `sts:AssumeRoleWithWebIdentity` with `sub` like `owner:<team_slug>:project:model-grand-prix:environment:production`, attach the policy above, then set `AWS_ROLE_ARN`, `AWS_REGION=us-east-1`, and optionally `DEMO_ACCESS_CODE` in project settings. Fallback: the least-privilege IAM user's keys as Vercel *Sensitive* env vars (`AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`), deleted after the event. Hit `/api/whoami` to verify.

## Cost
A typical race is a fraction of a cent across the four cars (a few hundred input and output tokens each). Set an AWS Budget (e.g. $50 with alerts at $10/$25).

## Roadmap
- **Tier 1**: Guardrails lane, CSV upload for your own workload, cost-at-scale memo, constraint knockouts (black flag), podium, one-page memo export, cost-at-scale slider on true cost, workload-level judge/winner per task type, CSV/Markdown export, router contrast strip.
- **Tier 2**: team-radio quips, tool-use test, image/PDF inputs with DID NOT QUALIFY.

Generic night street-circuit styling; not affiliated with any racing series, team or event.

## Author
Dhyey Desai
