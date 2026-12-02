"use client";

import { motion } from "motion/react";
import type { Stamp as StampT } from "@/lib/stamps";

const TONES: Record<StampT["tone"], string> = {
  gold: "border-gold text-gold",
  green: "border-[#3BE08B] text-[#3BE08B]",
  red: "border-[#FF5A5A] text-[#FF5A5A]",
  amber: "border-[#FF9F43] text-[#FF9F43]",
  slate: "border-[#8B95B5] text-[#8B95B5]",
};

export function Stamp({ stamp, delay = 0 }: { stamp: StampT; delay?: number }) {
  return (
    <motion.span
      title={stamp.quip}
      initial={{ scale: 2.2, rotate: -14, opacity: 0 }}
      animate={{ scale: 1, rotate: -4, opacity: 1 }}
      transition={{ type: "spring", stiffness: 420, damping: 18, delay }}
      className={`inline-flex items-center rounded-[4px] border-2 px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider ${TONES[stamp.tone]}`}
    >
      {stamp.label}
    </motion.span>
  );
}
