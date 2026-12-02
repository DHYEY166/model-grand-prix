/**
 * Strict-ish JSON validity for extraction lanes. The reply must be a single
 * JSON object. One surrounding markdown code fence is forgiven (common and
 * trivially strippable); any prose before or after is not.
 */
export interface JsonCheck {
  valid: boolean;
  reason?: string;
  fenced?: boolean;
}

export function checkJson(text: string): JsonCheck {
  let s = text.trim();
  if (!s) return { valid: false, reason: "empty reply" };
  let fenced = false;
  const fence = s.match(/^```(?:json)?\s*\n([\s\S]*?)\n?```$/i);
  if (fence) {
    s = fence[1].trim();
    fenced = true;
  }
  if (!s.startsWith("{")) return { valid: false, reason: "prose before the JSON", fenced };
  try {
    const parsed: unknown = JSON.parse(s);
    if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { valid: false, reason: "not a JSON object", fenced };
    }
    return { valid: true, fenced };
  } catch {
    return { valid: false, reason: "does not parse", fenced };
  }
}
