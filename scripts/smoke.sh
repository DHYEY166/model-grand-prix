#!/usr/bin/env bash
# One tiny Converse call per race model (maxTokens 20, a fraction of a cent total).
set -uo pipefail
REGION="${AWS_REGION:-us-east-1}"
PROFILE_ARGS=(); [ -n "${AWS_PROFILE:-}" ] && PROFILE_ARGS=(--profile "$AWS_PROFILE")
for m in us.amazon.nova-2-lite-v1:0 openai.gpt-oss-120b-1:0 us.meta.llama4-maverick-17b-instruct-v1:0 mistral.mistral-large-3-675b-instruct us.anthropic.claude-sonnet-5-5 us.anthropic.claude-haiku-5-5; do
  echo "== $m"
  aws bedrock-runtime converse --region "$REGION" "${PROFILE_ARGS[@]}" --model-id "$m" \
    --messages '[{"role":"user","content":[{"text":"Say vroom"}]}]' \
    --inference-config '{"maxTokens":20}' \
    --query 'output.message.content[-1].text' --output text || echo "   FAILED (check model access / IAM)"
done
