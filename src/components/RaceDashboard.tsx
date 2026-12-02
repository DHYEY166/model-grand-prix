"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useState } from "react";
import presets from "@/config/presets.json";
import { PRICE_SOURCE } from "@/config/models.config";
import { PERSONAS } from "@/config/personas";
import { QUERY_TYPES, QUERY_TYPE_LIST, type QueryType } from "@/config/query-types";
import sampleReplay from "@/fixtures/replays/sample-chargeback.json";
import { formatMs, formatUsd } from "@/lib/cost";
import type { ReplayFile } from "@/lib/race-events";
import { computeStamps } from "@/lib/stamps";
import { useRace } from "@/lib/use-race";
import { usePostRace } from "@/lib/use-post-race";
import { computeVerdict } from "@/lib/post-race";
import { VerdictCard } from "./VerdictCard";
import { LaneCard } from "./LaneCard";
import { StartLights } from "./StartLights";
import { TimingTower } from "./TimingTower";
import { Track } from "./Track";
import { WhoAmI, type Who } from "./WhoAmI";
import { WorkloadTab } from "./WorkloadTab";

const REPLAY = sampleReplay as ReplayFile;
type Source = "live" | "replay";
type Tab = "single" | "workload";

export function RaceDashboard() {
  const [tab, setTab] = useState<Tab>("single");
  const [queryType, setQueryType] = useState<QueryType>("extraction");
  const [prompt, setPrompt] = useState<string>(presets[0].prompt);
  const [presetId, setPresetId] = useState<string>(presets[0].id);
  const [source, setSource] = useState<Source>("replay");
  const [who, setWho] = useState<Who | null>(null);
  const [accessCode, setAccessCode] = useState(() =>
    typeof window === "undefined" ? "" : (window.localStorage.getItem("mgp-code") ?? ""),
  );
  const [needsCode, setNeedsCode] = useState(false);
  const { state: race, startLive, startReplay, reset } = useRace(queryType);
  const post = usePostRace();
  const { clear: clearPost, runSample, runLive } = post;
  const [postFor, setPostFor] = useState<string | null>(null);

  // Health check decides the default source: live if AWS answers, replay otherwise.
  useEffect(() => {
    let alive = true;
    fetch("/api/whoami")
      .then((r) => r.json())
      .then((j: Who) => {
        if (!alive) return;
        setWho(j);
        if (j.ok) setSource("live");
      })
      .catch(() => alive && setWho({ ok: false, message: "unreachable" }));
    if (new URLSearchParams(window.location.search).get("autoplay") === "replay") {
      startReplay(REPLAY, 1);
    }
    return () => {
      alive = false;
    };
  }, [startReplay]);

  const checksJson = QUERY_TYPES[race.queryType].checksJson;
  const stamps = useMemo(() => computeStamps(race.lanes, checksJson), [race.lanes, checksJson]);
  const busy = race.phase === "lights" || race.phase === "racing";
  const verdict = useMemo(() => computeVerdict(race.lanes, post.repairs, post.judge), [race.lanes, post.repairs, post.judge]);

  // When a race finishes: run repairs + judge (live) or show sample results (replay).
  useEffect(() => {
    if (race.phase !== "finished" || !race.raceId || postFor === race.raceId) return;
    const t = window.setTimeout(() => {
      setPostFor(race.raceId);
      if (race.raceId === "sample-chargeback" && REPLAY.post) runSample(REPLAY.post);
      else void runLive(race, prompt, accessCode || undefined);
    }, 0);
    return () => window.clearTimeout(t);
  }, [race, postFor, prompt, accessCode, runSample, runLive]);

  async function go() {
    clearPost();
    setPostFor(null);
    if (source === "replay") {
      setQueryType(REPLAY.queryType);
      setPrompt(REPLAY.prompt);
      setPresetId("chargeback");
      await startReplay(REPLAY, 1);
      return;
    }
    if (accessCode) window.localStorage.setItem("mgp-code", accessCode);
    const r = await startLive(prompt, queryType, accessCode || undefined);
    if (r.needsCode) setNeedsCode(true);
  }

  function saveReplay() {
    const file: ReplayFile = {
      version: 1,
      label: `Recorded race · ${presets.find((p) => p.id === presetId)?.label ?? queryType}`,
      synthetic: false,
      recordedAt: new Date().toISOString(),
      prompt,
      queryType: race.queryType,
      events: race.events,
    };
    const url = URL.createObjectURL(new Blob([JSON.stringify(file, null, 1)], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `replay-${presetId}-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const finished = race.lanes.filter((l) => l.status === "done");
  const fastest = [...finished].sort((a, b) => (a.totalMs ?? 0) - (b.totalMs ?? 0))[0];
  const cheapest = [...finished].filter((l) => l.trueCost != null).sort((a, b) => a.trueCost! - b.trueCost!)[0];
  const spend = finished.reduce((s, l) => s + (l.trueCost ?? 0), 0);

  return (
    <div className="mx-auto w-full max-w-[1400px] px-4 pb-16 pt-6 md:px-8">
      {/* header */}
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Logo />
          <div>
            <h1 className="font-display text-2xl font-bold tracking-[0.12em] text-ink md:text-3xl">
              MODEL <span className="text-gold">GRAND PRIX</span>
            </h1>
            <p className="text-[13px] text-muted">Four Bedrock models. One prompt. Real latency, tokens and cost. Pick the one you ship.</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <WhoAmI who={who} />
          <nav className="flex rounded-xl border border-line bg-panel p-1 text-sm">
            {(["single", "workload"] as Tab[]).map((t) => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={`rounded-lg px-3 py-1.5 font-display tracking-wide transition ${tab === t ? "bg-gold text-[#0A0E1A]" : "text-muted hover:text-ink"}`}
              >
                {t === "single" ? "Single race" : "Workload"}
              </button>
            ))}
          </nav>
        </div>
      </header>

      {tab === "workload" ? (
        <div className="mt-6">
          <WorkloadTab accessCode={accessCode || undefined} />
        </div>
      ) : (
        <>
          {/* control panel */}
          <section className="mt-6 grid gap-4 rounded-2xl border border-line bg-panel/80 p-4 lg:grid-cols-[1fr_auto]">
            <div className="min-w-0 space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                {QUERY_TYPE_LIST.map((qt) => (
                  <button
                    key={qt.id}
                    title={qt.hint}
                    disabled={busy}
                    onClick={() => {
                      setQueryType(qt.id);
                      reset(qt.id);
                    }}
                    className={`rounded-full border px-3 py-1 text-[12px] transition ${
                      queryType === qt.id ? "border-gold bg-gold/10 text-gold" : "border-line text-muted hover:border-muted hover:text-ink"
                    }`}
                  >
                    {qt.label}
                  </button>
                ))}
                <span className="mx-1 h-5 w-px bg-line" />
                {presets.map((p) => (
                  <button
                    key={p.id}
                    disabled={busy}
                    onClick={() => {
                      setPresetId(p.id);
                      setPrompt(p.prompt);
                      setQueryType(p.type as QueryType);
                      reset(p.type as QueryType);
                    }}
                    className={`rounded-full px-3 py-1 text-[12px] transition ${
                      presetId === p.id ? "bg-ink text-[#0A0E1A]" : "bg-[#0d1322] text-muted hover:text-ink"
                    }`}
                  >
                    {p.emoji} {p.label}
                  </button>
                ))}
              </div>
              <textarea
                value={source === "replay" ? REPLAY.prompt : prompt}
                onChange={(e) => {
                  setPrompt(e.target.value);
                  setPresetId("custom");
                }}
                disabled={busy || source === "replay"}
                rows={4}
                className="w-full resize-y rounded-xl border border-line bg-[#070a13] p-3 font-mono text-[12.5px] leading-relaxed text-ink outline-none focus:border-gold/60 disabled:opacity-70"
                placeholder="Type a query, or pick a preset…"
              />
            </div>
            <div className="flex flex-col justify-between gap-3 lg:w-72">
              <div className="flex rounded-xl border border-line bg-[#0b111e] p-1 text-[12px]">
                {(["live", "replay"] as Source[]).map((s) => (
                  <button
                    key={s}
                    disabled={busy}
                    onClick={() => setSource(s)}
                    className={`flex-1 rounded-lg px-3 py-1.5 font-mono uppercase tracking-widest transition ${
                      source === s ? "bg-[#1b2440] text-ink" : "text-muted hover:text-ink"
                    }`}
                  >
                    {s === "live" ? "● Live Bedrock" : "↺ Replay"}
                  </button>
                ))}
              </div>
              {source === "replay" && (
                <p className="text-[11px] leading-snug text-muted">
                  {REPLAY.label}. {REPLAY.synthetic ? "Authored timings, not a recorded run: record a real race and swap it in before demo day." : ""}
                </p>
              )}
              {needsCode && source === "live" && (
                <input
                  value={accessCode}
                  onChange={(e) => setAccessCode(e.target.value)}
                  placeholder="Demo access code"
                  className="rounded-lg border border-line bg-[#070a13] px-3 py-2 font-mono text-[12px] text-ink outline-none focus:border-gold/60"
                />
              )}
              <div className="flex items-center justify-between gap-3">
                <StartLights phase={race.phase} />
              </div>
              <div className="flex gap-2">
                <motion.button
                  whileTap={{ scale: 0.97 }}
                  onClick={go}
                  disabled={busy || (source === "live" && !prompt.trim())}
                  className="flex-1 rounded-xl bg-gradient-to-r from-[#FF2D2D] to-[#FF6A3D] px-4 py-3 font-display text-sm font-bold tracking-[0.25em] text-white shadow-[0_0_24px_rgba(255,45,45,0.35)] transition hover:brightness-110 disabled:opacity-50"
                >
                  {busy ? "RACING…" : "LIGHTS OUT"}
                </motion.button>
                {race.phase === "finished" && source === "live" && (
                  <button onClick={saveReplay} title="Download this race as a replay JSON" className="rounded-xl border border-line px-3 text-[12px] text-muted hover:text-ink">
                    Save replay
                  </button>
                )}
              </div>
            </div>
          </section>

          <AnimatePresence>
            {race.error && (
              <motion.div
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#FF5A5A]/40 bg-[#FF5A5A]/10 px-4 py-3 text-sm text-[#FFC2C2]"
              >
                <span>
                  <b className="font-mono text-[#FF5A5A]">RED FLAG</b> {race.error}
                </span>
                <button
                  onClick={() => {
                    setSource("replay");
                    clearPost();
                    setPostFor(null);
                    startReplay(REPLAY, 1);
                  }}
                  className="rounded-lg border border-[#FF5A5A]/50 px-3 py-1 text-[12px] hover:bg-[#FF5A5A]/20"
                >
                  Run the replay instead
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          {/* track + tower */}
          <section className="mt-4 grid gap-4 lg:grid-cols-[1fr_320px]">
            <Track race={race} />
            <div className="flex flex-col gap-4">
              <TimingTower race={race} />
              <div className="grid grid-cols-3 gap-2 rounded-2xl border border-line bg-panel p-3 text-center">
                <Summary label="Fastest" value={fastest ? PERSONAS[fastest.lane].short : "—"} sub={fastest ? formatMs(fastest.totalMs) : ""} />
                <Summary label="Cheapest" value={cheapest ? PERSONAS[cheapest.lane].short : "—"} sub={cheapest ? formatUsd(cheapest.trueCost) : ""} />
                <Summary label="Race spend" value={formatUsd(finished.length ? spend : null)} sub={`${finished.length}/4 finished`} />
              </div>
            </div>
          </section>

          <VerdictCard verdict={verdict} judge={post.judge} />

          {/* lanes */}
          <section className="mt-4 grid gap-4 md:grid-cols-2">
            {race.lanes.map((l) => (
              <LaneCard key={l.lane} lane={l} stamps={stamps[l.lane] ?? []} checksJson={checksJson} repair={post.repairs[l.lane]} score={post.judge.scores[l.lane]} judging={post.judge.status === "running"} />
            ))}
          </section>
        </>
      )}

      <footer className="mt-10 space-y-1 border-t border-line pt-4 text-[11px] leading-relaxed text-muted">
        <p>
          Prices per 1M tokens, {PRICE_SOURCE.retrievedAt}: {PRICE_SOURCE.source.split(",")[0]}. {PRICE_SOURCE.note}
        </p>
        <p>True cost = sticker + schema-repair retries + failed tool turns + guardrail blocks. Schema-repair pit stops are included; tool turns and guardrail blocks are not built yet.</p>
        <p>Runs on your own AWS account. Generic night street-circuit styling, not affiliated with any racing series, team or event. No company logos.</p>
      </footer>
    </div>
  );
}

function Summary({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div>
      <div className="font-mono text-[9px] uppercase tracking-[0.2em] text-muted">{label}</div>
      <div className="font-display text-sm font-semibold text-ink">{value}</div>
      <div className="font-mono text-[10.5px] text-gold">{sub}</div>
    </div>
  );
}

function Logo() {
  return (
    <svg viewBox="0 0 40 40" className="h-11 w-11" aria-hidden>
      <rect width="40" height="40" rx="10" fill="#121829" stroke="#1F2940" />
      {Array.from({ length: 16 }).map((_, i) => {
        const r = Math.floor(i / 4);
        const c = i % 4;
        return (r + c) % 2 === 0 ? <rect key={i} x={8 + c * 6} y={8 + r * 6} width={6} height={6} fill="#E8ECF8" /> : null;
      })}
      <path d="M6 33 Q 20 26 34 33" stroke="#F5C451" strokeWidth="2.5" fill="none" strokeLinecap="round" />
    </svg>
  );
}
