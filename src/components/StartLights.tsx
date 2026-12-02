"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import type { RaceState } from "@/lib/race-state";

/** Five start lights. They come on one by one, then all go out: lights out. */
export function StartLights({ phase }: { phase: RaceState["phase"] }) {
  const [lit, setLit] = useState(0);
  const [out, setOut] = useState(false);

  useEffect(() => {
    if (phase !== "lights") return;
    const timers: number[] = [];
    timers.push(window.setTimeout(() => { setOut(false); setLit(0); }, 0));
    for (let i = 1; i <= 5; i++) timers.push(window.setTimeout(() => setLit(i), i * 420));
    timers.push(window.setTimeout(() => { setLit(0); setOut(true); }, 2550));
    timers.push(window.setTimeout(() => setOut(false), 3700));
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [phase]);

  return (
    <div className="flex items-center gap-4">
      <div className="flex gap-1.5 rounded-xl border border-line bg-[#05070d] px-3 py-2 shadow-[inset_0_0_12px_rgba(0,0,0,0.8)]">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="flex flex-col gap-1">
            {[0, 1].map((r) => (
              <span
                key={r}
                className={`block h-3.5 w-3.5 rounded-full transition-all duration-100 ${
                  i < lit ? "bg-[#FF2D2D] shadow-[0_0_10px_3px_rgba(255,45,45,0.75)]" : "bg-[#2a0d10]"
                }`}
              />
            ))}
          </div>
        ))}
      </div>
      <AnimatePresence>
        {out && (
          <motion.span
            initial={{ opacity: 0, scale: 1.4, x: -8 }}
            animate={{ opacity: 1, scale: 1, x: 0 }}
            exit={{ opacity: 0 }}
            className="font-display text-lg font-bold tracking-[0.3em] text-gold"
          >
            LIGHTS OUT
          </motion.span>
        )}
      </AnimatePresence>
    </div>
  );
}
