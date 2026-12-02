"use client";

import { useCallback, useState } from "react";
import type { LaneId } from "@/config/models.config";
import { QUERY_TYPES } from "@/config/query-types";
import { stickerCost } from "./cost";
import { checkJson } from "./json-check";
import { EMPTY_JUDGE, type JudgeState, type PostFixture, type Repair } from "./post-race";
import type { RaceState } from "./race-state";

const hdr = (code?: string): Record<string, string> => ({ "Content-Type": "application/json", ...(code ? { "x-demo-code": code } : {}) });

/** After a race: schema-repair pit stops for invalid JSON, then the judge. */
export function usePostRace() {
  const [repairs, setRepairs] = useState<Partial<Record<LaneId, Repair>>>({});
  const [judge, setJudge] = useState<JudgeState>(EMPTY_JUDGE);

  const clear = useCallback(() => {
    setRepairs({});
    setJudge(EMPTY_JUDGE);
  }, []);

  const runSample = useCallback((post: PostFixture) => {
    setTimeout(() => {
      setRepairs(Object.fromEntries(Object.entries(post.repairs).map(([k, v]) => [k, { ...v, status: "done", sample: true }])) as Partial<Record<LaneId, Repair>>);
      setJudge({ status: "running", scores: {}, usage: null, cost: null, sample: true });
    }, 600);
    setTimeout(() => setJudge({ status: "done", scores: post.judge.scores, usage: post.judge.usage, cost: post.judge.cost, sample: true }), 1800);
  }, []);

  const runLive = useCallback(async (race: RaceState, prompt: string, code?: string) => {
    const finished = race.lanes.filter((l) => l.status === "done");
    if (!finished.length) return;
    const finalText: Record<string, string> = Object.fromEntries(finished.map((l) => [l.lane, l.text]));

    if (QUERY_TYPES[race.queryType].checksJson) {
      const bad = finished.filter((l) => l.json && !l.json.valid);
      setRepairs(Object.fromEntries(bad.map((l) => [l.lane, { status: "running", ms: null, usage: null, cost: null, text: null, valid: null }])));
      await Promise.all(
        bad.map(async (l) => {
          try {
            const res = await fetch("/api/repair", { method: "POST", headers: hdr(code), body: JSON.stringify({ prompt, lane: l.lane, badText: l.text }) });
            const j = await res.json();
            if (!res.ok) throw new Error(j.message ?? "repair failed");
            const valid = checkJson(j.text).valid;
            if (valid) finalText[l.lane] = j.text;
            setRepairs((r) => ({ ...r, [l.lane]: { status: "done", ms: j.ms, usage: j.usage, cost: stickerCost(l.modelId, j.usage), text: j.text, valid } }));
          } catch {
            setRepairs((r) => ({ ...r, [l.lane]: { status: "failed", ms: null, usage: null, cost: null, text: null, valid: false } }));
          }
        }),
      );
    }

    setJudge({ status: "running", scores: {}, usage: null, cost: null });
    try {
      const ids = finished.map((l) => l.lane).sort(() => Math.random() - 0.5); // blind + shuffled
      const letters = ids.map((lane, i) => ({ lane, id: String.fromCharCode(65 + i) }));
      const res = await fetch("/api/judge", {
        method: "POST",
        headers: hdr(code),
        body: JSON.stringify({ prompt, answers: letters.map((x) => ({ id: x.id, text: finalText[x.lane] || "(empty)" })) }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.message ?? "judge unavailable");
      const scores: JudgeState["scores"] = {};
      for (const s of j.scores as { id: string; correctness: number; reason: string }[]) {
        const lane = letters.find((x) => x.id === s.id)?.lane;
        if (lane) scores[lane] = { correctness: s.correctness, reason: s.reason };
      }
      if (!Object.keys(scores).length) throw new Error("no scores parsed");
      setJudge({ status: "done", scores, usage: j.usage, cost: stickerCost("us.amazon.nova-2-lite-v1:0", j.usage) });
    } catch (e) {
      setJudge({ status: "unavailable", scores: {}, usage: null, cost: null, message: e instanceof Error ? e.message : String(e) });
    }
  }, []);

  return { repairs, judge, clear, runSample, runLive };
}
