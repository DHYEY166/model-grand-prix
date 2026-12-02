import { GetCallerIdentityCommand } from "@aws-sdk/client-sts";
import { connection } from "next/server";
import { bedrockRegion, credentialMode, errorCode, errorMessage, getSts } from "@/lib/bedrock";

/**
 * Health check: proves the deployment can get AWS credentials.
 * GetCallerIdentity needs no IAM permission. Account id is masked.
 */
function maskAccount(id?: string) {
  if (!id) return null;
  return `${"•".repeat(Math.max(0, id.length - 4))}${id.slice(-4)}`;
}

function maskArn(arn: string | undefined, account: string | undefined) {
  if (!arn) return null;
  return account ? arn.replace(account, maskAccount(account)!) : arn;
}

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
      account: maskAccount(out.Account),
      arn: maskArn(out.Arn, out.Account),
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
