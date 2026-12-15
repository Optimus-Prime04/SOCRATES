"use client";

import React from "react";
import { Award, CheckCircle2, Sparkles, Square } from "lucide-react";

export type ShowcaseStage =
  | "idle"
  | "baseline"
  | "misconception"
  | "cutaway"
  | "repair"
  | "completed";

interface LiveShowcaseBarProps {
  stage: ShowcaseStage;
  onStop: () => void;
  onOpenReport: () => void;
}

const STAGE_COPY: Record<
  Exclude<ShowcaseStage, "idle">,
  { step: string; detail: string }
> = {
  baseline: {
    step: "Showcase 1/4 · Baseline Prediction",
    detail: "Resetting concept graph & priming 3D optical/physics state...",
  },
  misconception: {
    step: "Showcase 2/4 · Live Contradiction -> RED",
    detail:
      "Student states common misconception -> Node flips Red, camera flies, Ghost comparison triggers.",
  },
  cutaway: {
    step: "Showcase 3/4 · 3D Explode Inspection",
    detail: "Separating assembly geometry & pulsing callouts while Socrates probes...",
  },
  repair: {
    step: "Showcase 4/4 · Causal Repair -> GREEN",
    detail: "Student corrects causal mechanism -> Node verified Green!",
  },
  completed: {
    step: "Showcase Complete · Concept Verified",
    detail: "End-to-end Misconception -> 3D Re-aim -> Green Proof finished.",
  },
};

export function LiveShowcaseBar({
  stage,
  onStop,
  onOpenReport,
}: LiveShowcaseBarProps) {
  if (stage === "idle") return null;

  const info = STAGE_COPY[stage];
  const isDone = stage === "completed";

  return (
    <div
      role="status"
      aria-live="polite"
      className="animate-screen-enter mx-2.5 mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#0266FF]/35 bg-gradient-to-r from-[#121829] via-[#151A28] to-[#121D22] px-3.5 py-2 text-xs shadow-lg"
    >
      <div className="flex min-w-0 items-center gap-2">
        {isDone ? (
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
        ) : (
          <Sparkles className="h-4 w-4 shrink-0 animate-pulse text-[#60A5FA]" />
        )}
        <div className="min-w-0">
          <span className="font-semibold text-white">{info.step}</span>
          <span className="ml-2 hidden text-[11px] text-zinc-300 sm:inline">
            {info.detail}
          </span>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        {isDone && (
          <button
            type="button"
            onClick={onOpenReport}
            className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-3 py-1 text-[11px] font-semibold text-emerald-200 transition-colors hover:bg-emerald-500/30"
          >
            <Award className="h-3 w-3" />
            Open Proof Report
          </button>
        )}
        <button
          type="button"
          onClick={onStop}
          className="inline-flex items-center gap-1 rounded-full bg-white/[0.08] px-2.5 py-1 text-[11px] font-medium text-zinc-200 hover:bg-white/[0.15]"
        >
          <Square className="h-2.5 w-2.5 fill-current" />
          {isDone ? "Dismiss" : "Stop"}
        </button>
      </div>
    </div>
  );
}
