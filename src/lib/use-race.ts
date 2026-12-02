"use client";

import { useCallback, useReducer, useRef } from "react";
import { RACE_LANES, type LaneId } from "@/config/models.config";
import type { QueryType } from "@/config/query-types";
import type { RaceEvent, ReplayFile } from "./race-events";
import { initialRace, raceReducer } from "./race-state";

const LIGHTS_MS = 2600; // five lights, ~0.5s apart, then lights out

export const DEFAULT_LANES = RACE_LANES.map((l) => ({ lane: l.id, modelId: l.modelId }));

/** Parse an SSE byte stream into RaceEvents. Comments (heartbeats) are ignored. */
export async function* readSse(res: Response): AsyncGenerator<RaceEvent> {
  const reader = res.body!.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    let idx: number;
    while ((idx = buf.indexOf("\n\n")) !== -1) {
      const chunk = buf.slice(0, idx);
      buf = buf.slice(idx + 2);
      const data = chunk
        .split("\n")
        .filter((line) => line.startsWith("data: "))
        .map((line) => line.slice(6))
        .join("\n");
      if (data) yield JSON.parse(data) as RaceEvent;
    }
  }
}

export async function postRace(prompt: string, queryType: QueryType, accessCode?: string, signal?: AbortSignal, lanes?: LaneId[]) {
  return fetch("/api/race", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(accessCode ? { "x-demo-code": accessCode } : {}) },
    body: JSON.stringify({ prompt, queryType, lanes }),
    signal,
  });
}

export function useRace(queryType: QueryType) {
  const [state, dispatch] = useReducer(raceReducer, initialRace(queryType, DEFAULT_LANES));
  const abortRef = useRef<AbortController | null>(null);
  const timersRef = useRef<number[]>([]);

  const stop = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    timersRef.current.forEach((t) => window.clearTimeout(t));
    timersRef.current = [];
  }, []);

  const reset = useCallback(
    (qt: QueryType) => {
      stop();
      dispatch({ type: "reset", queryType: qt, lanes: DEFAULT_LANES });
    },
    [stop],
  );

  const lights = useCallback(
    () =>
      new Promise<void>((resolve) => {
        dispatch({ type: "lights" });
        timersRef.current.push(window.setTimeout(resolve, LIGHTS_MS));
      }),
    [],
  );

  const startLive = useCallback(
    async (prompt: string, qt: QueryType, accessCode?: string): Promise<{ needsCode?: boolean }> => {
      reset(qt);
      const ac = new AbortController();
      abortRef.current = ac;
      // Fire the request when the lights go out. TTFT is measured on the server clock.
      await lights();
      if (ac.signal.aborted) return {};
      try {
        const res = await postRace(prompt, qt, accessCode, ac.signal);
        if (!res.ok || !res.body) {
          const body = (await res.json().catch(() => ({}))) as { error?: string; message?: string };
          dispatch({ type: "fail", message: body.message ?? `Race failed (HTTP ${res.status})` });
          return { needsCode: body.error === "access_code_required" };
        }
        for await (const ev of readSse(res)) dispatch({ type: "event", event: ev });
      } catch (err) {
        if (!ac.signal.aborted) dispatch({ type: "fail", message: err instanceof Error ? err.message : String(err) });
      }
      return {};
    },
    [lights, reset],
  );

  const startReplay = useCallback(
    async (replay: ReplayFile, speed = 1) => {
      reset(replay.queryType);
      await lights();
      for (const ev of replay.events) {
        timersRef.current.push(window.setTimeout(() => dispatch({ type: "event", event: ev }), ev.ms / speed));
      }
    },
    [lights, reset],
  );

  return { state, startLive, startReplay, reset, stop };
}
