#!/usr/bin/env bash
# Lists the 4 race models offered in the region and their lifecycle status.
set -euo pipefail
REGION="${AWS_REGION:-us-east-1}"
PROFILE_ARGS=(); [ -n "${AWS_PROFILE:-}" ] && PROFILE_ARGS=(--profile "$AWS_PROFILE")
aws bedrock list-foundation-models --region "$REGION" "${PROFILE_ARGS[@]}" \
  --query "modelSummaries[?contains(modelId,'nova-2-lite')||contains(modelId,'gpt-oss-120b')||contains(modelId,'llama4-maverick')||contains(modelId,'mistral-large-3')||contains(modelId,'claude-sonnet-5-5')||contains(modelId,'claude-haiku-5-5')].[modelId,modelLifecycle.status]" \
  --output table
