import "server-only";
import { BedrockRuntimeClient } from "@aws-sdk/client-bedrock-runtime";
import { STSClient } from "@aws-sdk/client-sts";
import { awsCredentialsProvider } from "@vercel/oidc-aws-credentials-provider";
import type { AwsCredentialIdentityProvider } from "@smithy/types";

/**
 * One credentials switch for every AWS client:
 * - On Vercel, AWS_ROLE_ARN is set: exchange the Vercel OIDC token for
 *   short-lived role credentials (no keys anywhere).
 * - Locally, AWS_ROLE_ARN is empty: the default provider chain picks up an
 *   SSO / IAM Identity Center profile via AWS_PROFILE after `aws sso login`.
 * - Fallback: AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY of a least-privilege
 *   IAM user (never root keys), also read by the default chain.
 */
export function bedrockRegion(): string {
  return process.env.BEDROCK_REGION || process.env.AWS_REGION || "us-east-1";
}

export function credentialMode(): "vercel-oidc" | "default-chain" {
  return process.env.AWS_ROLE_ARN ? "vercel-oidc" : "default-chain";
}

function credentials(): AwsCredentialIdentityProvider | undefined {
  const roleArn = process.env.AWS_ROLE_ARN;
  if (!roleArn) return undefined; // SDK default chain
  return awsCredentialsProvider({
    roleArn,
    roleSessionName: "model-grand-prix",
    clientConfig: { region: bedrockRegion() },
  });
}

let bedrock: BedrockRuntimeClient | null = null;
let sts: STSClient | null = null;

export function getBedrock(): BedrockRuntimeClient {
  if (!bedrock) {
    bedrock = new BedrockRuntimeClient({
      region: bedrockRegion(),
      credentials: credentials(),
      // Timed lanes get exactly one attempt so retries can't hide in latency.
      maxAttempts: 1,
    });
  }
  return bedrock;
}

export function getSts(): STSClient {
  if (!sts) {
    sts = new STSClient({ region: bedrockRegion(), credentials: credentials() });
  }
  return sts;
}

/** Resolve credentials up front so a missing login fails fast with one clear error. */
export async function preflightCredentials(): Promise<{ ok: true } | { ok: false; message: string }> {
  try {
    const creds = await getBedrock().config.credentials();
    if (!creds?.accessKeyId) throw new Error("no credentials resolved");
    return { ok: true };
  } catch (err) {
    bedrock = null; // allow a retry after `aws sso login`
    sts = null;
    const detail = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      message:
        credentialMode() === "vercel-oidc"
          ? `Could not assume AWS_ROLE_ARN via Vercel OIDC (${detail}). Check the role trust policy, then hit /api/whoami.`
          : `No AWS credentials found (${detail}). Locally run \`aws sso login --profile <profile>\` and set AWS_PROFILE in .env.local, or use Replay mode.`,
    };
  }
}

export function errorCode(err: unknown): string {
  if (err && typeof err === "object") {
    const e = err as { name?: string; Code?: string };
    return e.name || e.Code || "Error";
  }
  return "Error";
}

export function errorMessage(err: unknown): string {
  if (err instanceof Error) return err.message.slice(0, 400);
  return String(err).slice(0, 400);
}
