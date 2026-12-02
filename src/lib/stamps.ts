import type { LaneId } from "@/config/models.config";
import type { LaneState } from "./race-state";

/**
 * Tier 0 stamps: deterministic rules on the metrics. No judge model.
 * Tier 1 adds judge-based stamps (CHEAPEST THAT DIDN'T EMBARRASS ITSELF,
 * OVERQUALIFIED with a quality check, podium).
 */
export type StampKind =
  | "SPEED_DEMON"
  | "FIRST_PAST_THE_FLAG"
  | "CHEAPEST_FINISHER"
  | "BIG_SPENDER"
  | "LOST_THE_JSON"
  | "CLEAN_JSON"
  | "THROTTLED"
  | "NO_GARAGE_PASS"
  | "DNF";

export interface Stamp {
  kind: StampKind;
  label: string;
  quip: string;
  tone: "gold" | "green" | "red" | "amber" | "slate";
}

const COPY: Record<StampKind, Omit<Stamp, "kind">> = {
  SPEED_DEMON: { label: "SPEED DEMON", quip: "Fastest reaction off the lights.", tone: "gold" },
  FIRST_PAST_THE_FLAG: { label: "FIRST PAST THE FLAG", quip: "Lowest total latency.", tone: "gold" },
  CHEAPEST_FINISHER: { label: "CHEAPEST FINISHER", quip: "Lowest true cost that actually finished.", tone: "green" },
  BIG_SPENDER: { label: "BIG SPENDER", quip: "5x+ the cheapest finisher. Was it worth it?", tone: "amber" },
  LOST_THE_JSON: { label: "LOST THE JSON", quip: "Asked for JSON, got vibes.", tone: "red" },
  CLEAN_JSON: { label: "CLEAN JSON", quip: "Parses first time.", tone: "green" },
  THROTTLED: { label: "THROTTLED", quip: "Stuck in the pit lane. Check quotas.", tone: "red" },
  NO_GARAGE_PASS: { label: "NO GARAGE PASS", quip: "Credentials or model access problem. Check model access, IAM, or your login.", tone: "slate" },
  DNF: { label: "DNF", quip: "Did not finish.", tone: "red" },
};

function make(kind: StampKind): Stamp {
  return { kind, ...COPY[kind] };
}

export function computeStamps(lanes: LaneState[], checksJson: boolean): Record<LaneId, Stamp[]> {
  const out = Object.fromEntries(lanes.map((l) => [l.lane, [] as Stamp[]])) as Record<LaneId, Stamp[]>;

  for (const l of lanes) {
    if (l.status === "error") {
      if (/Throttl|TooManyRequests|ServiceQuota/i.test(l.errorCode ?? "")) out[l.lane].push(make("THROTTLED"));
      else if (
        /AccessDenied|UnrecognizedClient|ExpiredToken|Unauthorized/i.test(l.errorCode ?? "") ||
        (/ResourceNotFound|ValidationException/i.test(l.errorCode ?? "") &&
          /access|not authorized|not found|invalid model|model identifier/i.test(l.errorMessage ?? ""))
      )
        out[l.lane].push(make("NO_GARAGE_PASS"));
      else out[l.lane].push(make("DNF"));
    }
    if (l.status === "done" && checksJson && l.json) {
      out[l.lane].push(make(l.json.valid ? "CLEAN_JSON" : "LOST_THE_JSON"));
    }
  }

  const finished = lanes.filter((l) => l.status === "done");
  if (finished.length >= 2) {
    const byTtft = finished.filter((l) => l.ttftMs != null).sort((a, b) => a.ttftMs! - b.ttftMs!);
    if (byTtft[0]) out[byTtft[0].lane].push(make("SPEED_DEMON"));
    const byTotal = [...finished].sort((a, b) => (a.totalMs ?? Infinity) - (b.totalMs ?? Infinity));
    if (byTotal[0]) out[byTotal[0].lane].push(make("FIRST_PAST_THE_FLAG"));

    const eligible = finished.filter((l) => l.trueCost != null && (!checksJson || l.json?.valid));
    const byCost = [...eligible].sort((a, b) => a.trueCost! - b.trueCost!);
    const cheapest = byCost[0];
    if (cheapest) {
      out[cheapest.lane].push(make("CHEAPEST_FINISHER"));
      for (const l of finished) {
        if (l.lane !== cheapest.lane && l.trueCost != null && cheapest.trueCost! > 0 && l.trueCost / cheapest.trueCost! >= 5) {
          out[l.lane].push(make("BIG_SPENDER"));
        }
      }
    }
  }
  return out;
}
