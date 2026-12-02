import { GetCallerIdentityCommand } from "@aws-sdk/client-sts";
import { connection } from "next/server";
import { bedrockRegion, credentialMode, errorCode, errorMessage, getSts } from "@/lib/bedrock";

/**
 * Health check: proves the deployment can get AWS credentials.
 * GetCallerIdentity needs no IAM permission. No account id or ARN is returned.
 */
export async function GET() {
  await connection(); // always run at request time, never prerender
  const region = bedrockRegion();
  const mode = credentialMode();
  try {
    const out = await getSts().send(new GetCallerIdentityCommand({}));
    return Response.json({
      ok: true,
      mode,
      region,
      connected: Boolean(out.Account),
    });
  } catch (err) {
    return Response.json(
      {
        ok: false,
        mode,
        region,
        error: errorCode(err),
        message: errorMessage(err),
        hint:
          mode === "vercel-oidc"
            ? "Check the IAM role trust policy (issuer, audience, sub) and AWS_ROLE_ARN."
            : "Run `aws sso login --profile <profile>` and set AWS_PROFILE in .env.local.",
      },
      { status: 503 },
    );
  }
}
