"use client";

import { useEffect, useRef, useState } from "react";
import { PERSONAS } from "@/config/personas";
import type { LaneId } from "@/config/models.config";
import type { LaneState, RaceState } from "@/lib/race-state";

/**
 * A generic night street circuit with a long "boulevard" straight, drawn as a
 * single SVG path. No official circuit, event or team marks.
 * Progress around the lap = tokens streamed / expected tokens.
 */
const TRACK_D =
  "M 120 470 L 760 470 C 860 470 900 430 900 370 L 900 300 C 900 250 860 230 820 230 L 700 230 C 660 230 640 210 640 170 C 640 130 610 110 570 110 L 330 110 C 280 110 260 140 260 180 L 260 220 C 260 260 230 280 190 280 L 150 280 C 100 280 80 310 80 350 L 80 430 C 80 455 95 470 120 470 Z";
const START_X = 330; // start/finish line on the boulevard straight
const LANE_OFFSETS = [-11, -4, 4, 11];

interface Pt {
  x: number;
  y: number;
  angle: number;
}

function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduced(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);
  return reduced;
}

function targetDistance(l: LaneState, idx: number, startOffset: number, total: number) {
  const grid = startOffset - (idx + 1) * 24;
  if (l.status === "grid" || l.status === "waiting") return grid;
  if (l.status === "error") return l.ttftMs == null ? grid : startOffset + l.progress * total;
  return startOffset + Math.max(0.01, l.progress) * total + (l.status === "done" ? 6 + idx * 2 : 0);
}

export function Track({ race }: { race: RaceState }) {
  const pathRef = useRef<SVGPathElement>(null);
  const reduced = useReducedMotion();
  const shown = useRef<Record<string, number>>({});
  const lanesRef = useRef(race.lanes);
  const [cars, setCars] = useState<Record<string, Pt>>({});

  // Chase each car's target distance every frame (or jump if reduced motion),
  // then project it onto the SVG path. All ref access stays inside the rAF loop.
  useEffect(() => {
    lanesRef.current = race.lanes;
    const p = pathRef.current;
    if (!p) return;
    const total = p.getTotalLength();
    const startOffset = START_X - 120; // path starts at x=120 on the straight
    const project = (dist: number, offset: number): Pt => {
      const d = ((dist % total) + total) % total;
      const a = p.getPointAtLength(d);
      const b = p.getPointAtLength((d + 2) % total);
      const angle = Math.atan2(b.y - a.y, b.x - a.x);
      return { x: a.x - Math.sin(angle) * offset, y: a.y + Math.cos(angle) * offset, angle: (angle * 180) / Math.PI };
    };
    let raf = 0;
    const tick = () => {
      let moving = false;
      const next: Record<string, Pt> = {};
      lanesRef.current.forEach((l, i) => {
        const target = targetDistance(l, i, startOffset, total);
        const cur = shown.current[l.lane] ?? target;
        let d = reduced ? target : cur + (target - cur) * 0.08;
        if (Math.abs(d - target) <= 0.3) d = target;
        else moving = true;
        shown.current[l.lane] = d;
        next[l.lane] = project(d, l.status === "error" ? 26 : LANE_OFFSETS[i % 4]);
      });
      setCars(next);
      if (moving) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [race.lanes, reduced]);

  return (
    <div className="relative overflow-hidden rounded-2xl border border-line bg-[radial-gradient(ellipse_at_top,#17203a_0%,#0A0E1A_60%)]">
      <svg viewBox="0 0 1000 560" className="block h-auto w-full" role="img" aria-label="Night street circuit with four model cars">
        <defs>
          <pattern id="chequer" width="8" height="8" patternUnits="userSpaceOnUse">
            <rect width="8" height="8" fill="#fff" />
            <rect width="4" height="4" fill="#0A0E1A" />
            <rect x="4" y="4" width="4" height="4" fill="#0A0E1A" />
          </pattern>
          <filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="4" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <filter id="carglow" x="-100%" y="-100%" width="300%" height="300%">
            <feGaussianBlur stdDeviation="6" />
          </filter>
          <filter id="dnf">
            <feColorMatrix type="saturate" values="0.05" />
          </filter>
          <linearGradient id="sky" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#1a1440" stopOpacity="0.9" />
            <stop offset="1" stopColor="#0A0E1A" stopOpacity="0" />
          </linearGradient>
        </defs>

        <Skyline />

        {/* track: glow, edge, asphalt, center dash */}
        <path d={TRACK_D} fill="none" stroke="#F5C451" strokeOpacity="0.12" strokeWidth="58" filter="url(#glow)" />
        <path d={TRACK_D} fill="none" stroke="#E8ECF8" strokeOpacity="0.85" strokeWidth="44" strokeLinejoin="round" />
        <path d={TRACK_D} fill="none" stroke="#C0392B" strokeWidth="44" strokeDasharray="10 10" strokeOpacity="0.55" strokeLinejoin="round" />
        <path ref={pathRef} d={TRACK_D} fill="none" stroke="#1A2133" strokeWidth="38" strokeLinejoin="round" />
        <path d={TRACK_D} fill="none" stroke="#F5C451" strokeOpacity="0.35" strokeWidth="1.5" strokeDasharray="14 18" />

        {/* start / finish */}
        <rect x={START_X - 5} y={451} width={10} height={38} fill="url(#chequer)" />
        <text x={START_X} y={510} textAnchor="middle" className="fill-[#8B95B5] font-mono" fontSize="11" letterSpacing="3">
          START · FINISH
        </text>
        <text x={560} y={510} textAnchor="middle" className="fill-[#F5C451] font-display" fontSize="13" letterSpacing="6" opacity="0.7">
          THE BOULEVARD
        </text>

        {/* grandstand lights along the straight */}
        {Array.from({ length: 22 }).map((_, i) => (
          <circle key={i} cx={140 + i * 29} cy={444} r={1.6} fill="#F5C451" opacity={0.5 + ((i * 37) % 5) / 10} />
        ))}

        {/* cars */}
        {race.lanes.map((l) =>
          cars[l.lane] ? <Car key={l.lane} lane={l.lane} pt={cars[l.lane]} state={l} /> : null,
        )}
      </svg>
      <div className="pointer-events-none absolute left-4 top-3 flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.25em] text-muted">
        <span className="inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-gold" /> Night circuit · {race.region ?? "us-east-1"}
      </div>
    </div>
  );
}

function Car({ lane, pt, state }: { lane: LaneId; pt: Pt; state: LaneState }) {
  const p = PERSONAS[lane];
  const moving = state.status === "running";
  const dnf = state.status === "error";
  return (
    <g transform={`translate(${pt.x} ${pt.y}) rotate(${pt.angle})`} filter={dnf ? "url(#dnf)" : undefined} opacity={dnf ? 0.55 : 1}>
      {moving && <ellipse cx={-14} cy={0} rx={18} ry={5} fill={p.livery.accent} opacity={0.45} filter="url(#carglow)" />}
      {/* rear wing, body, nose, front wing, cockpit */}
      <rect x={-13} y={-6} width={3} height={12} rx={1} fill={p.livery.secondary} />
      <path d="M -11 -4.5 L 6 -3.5 L 13 -1 L 13 1 L 6 3.5 L -11 4.5 Z" fill={p.livery.primary} stroke="#0A0E1A" strokeWidth={0.6} />
      <rect x={9} y={-5.5} width={2.5} height={11} rx={1} fill={p.livery.secondary} />
      <ellipse cx={-1} cy={0} rx={3.2} ry={2} fill="#0A0E1A" />
      <rect x={-5} y={-1} width={8} height={2} fill={p.livery.accent} opacity={0.9} />
      {/* wheels */}
      {[[-8, -6], [-8, 6], [7, -5.5], [7, 5.5]].map(([x, y], k) => (
        <rect key={k} x={x - 2} y={y - 1.4} width={4} height={2.8} rx={0.8} fill="#05070d" />
      ))}
      {/* number bubble stays upright-ish */}
      <g transform={`rotate(${-pt.angle}) translate(0 -16)`}>
        <rect x={-15} y={-7} width={30} height={13} rx={6.5} fill="#0A0E1A" stroke={p.livery.primary} strokeWidth={1} opacity={0.92} />
        <text x={0} y={2.5} textAnchor="middle" fontSize={8} className="font-mono" fill="#E8ECF8">
          {state.status === "done" ? "🏁" : dnf ? "DNF" : `#${p.number}`}
        </text>
      </g>
    </g>
  );
}

/** Generic hotel-row skyline with lit windows and a big glowing orb venue. */
const BUILDINGS = (() => {
  const out: { x: number; w: number; h: number; hue: string }[] = [];
  let x = 0;
  let seed = 7;
  const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
  while (x < 1000) {
    const w = 26 + Math.floor(rnd() * 44);
    const h = 40 + Math.floor(rnd() * 70);
    out.push({ x, w, h, hue: rnd() > 0.7 ? "#F5C451" : rnd() > 0.5 ? "#7FD3FF" : "#E8ECF8" });
    x += w + 4;
  }
  return out;
})();

function Skyline() {
  const buildings = BUILDINGS;
  return (
    <g opacity="0.55">
      <rect x="0" y="0" width="1000" height="130" fill="url(#sky)" />
      {buildings.map((b, i) => (
        <g key={i}>
          <rect x={b.x} y={110 - b.h} width={b.w} height={b.h} fill="#111832" />
          {Array.from({ length: Math.floor(b.h / 10) }).map((_, r) =>
            Array.from({ length: Math.floor(b.w / 9) }).map((__, c) =>
              (r * 7 + c * 3 + i) % 4 === 0 ? (
                <rect key={`${r}-${c}`} x={b.x + 4 + c * 9} y={110 - b.h + 5 + r * 10} width={3} height={3} fill={b.hue} opacity={0.55} />
              ) : null,
            ),
          )}
        </g>
      ))}
      <circle cx="780" cy="58" r="40" fill="#2B1B5E" />
      <circle cx="780" cy="58" r="40" fill="none" stroke="#B7A6FF" strokeOpacity="0.5" strokeWidth="2" />
      <circle cx="780" cy="58" r="30" fill="#6E4BFF" opacity="0.25" filter="url(#glow)" />
      <rect x="455" y="0" width="5" height="110" fill="#1b2346" />
      <circle cx="457.5" cy="6" r="3" fill="#FF5A5A" opacity="0.8" />
    </g>
  );
}
