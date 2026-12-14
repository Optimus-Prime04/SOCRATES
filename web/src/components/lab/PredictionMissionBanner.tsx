"use client";

import React, { useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Lock,
  Unlock,
  XCircle,
} from "lucide-react";
import { useStudioStore } from "@/store/useStudioStore";

export function PredictionMissionBanner() {
  const moduleSpec = useStudioStore((s) => s.module_spec);
  const activeMissionId = useStudioStore((s) => s.active_mission_id);
  const predictions = useStudioStore((s) => s.mission_predictions);
  const missionLocked = useStudioStore((s) => s.mission_locked);
  const setMissionLocked = useStudioStore((s) => s.setMissionLocked);
  const submitPrediction = useStudioStore((s) => s.submitMissionPrediction);
  const [expanded, setExpanded] = useState(false);

  const mission =
    moduleSpec.prediction_missions.find((m) => m.id === activeMissionId) ??
    moduleSpec.prediction_missions[0];

  if (!mission) return null;

  const attempt = predictions[mission.id];

  return (
    <div className="relative z-30 text-xs">
      {/* Compact single-row Prediction bar so 3D viewport gets maximum vertical space */}
      <div className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-[#141519] px-3 py-1.5">
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
          className="flex min-w-0 flex-1 items-center gap-2 text-left"
        >
          <span className="shrink-0 rounded-md bg-[#0266FF]/15 px-1.5 py-0.5 text-[10.5px] font-semibold text-[#60A5FA]">
            Prediction check
          </span>
          <span className="truncate text-[12px] font-medium text-zinc-200">
            {mission.prompt}
          </span>
          {attempt && (
            <span
              className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                attempt.is_correct
                  ? "bg-emerald-500/15 text-emerald-300"
                  : "bg-amber-500/15 text-amber-300"
              }`}
            >
              {attempt.is_correct ? "Correct" : "Observed"}
            </span>
          )}
        </button>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => setMissionLocked(!missionLocked)}
            className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-[10.5px] font-medium transition-colors ${
              missionLocked
                ? "bg-amber-500/15 text-amber-300"
                : "bg-[#1C1E24] text-zinc-400 hover:text-zinc-200"
            }`}
            title="Lock manual sliders until you commit a prediction"
          >
            {missionLocked ? (
              <>
                <Lock className="h-3 w-3" /> Locked
              </>
            ) : (
              <>
                <Unlock className="h-3 w-3" /> Lock sliders
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="inline-flex items-center gap-1 rounded-full bg-[#1C1E24] px-2.5 py-1 text-[10.5px] font-medium text-zinc-200 transition-colors hover:bg-[#252932]"
          >
            {expanded ? (
              <>
                Hide <ChevronUp className="h-3 w-3" />
              </>
            ) : (
              <>
                Predict <ChevronDown className="h-3 w-3" />
              </>
            )}
          </button>
        </div>
      </div>

      {/* Floating overlay card so opening prediction never resizes or shrinks the WebGL stage */}
      {expanded && (
        <div className="absolute inset-x-0 top-full mt-1.5 rounded-2xl border border-white/12 bg-[#141519]/96 p-3.5 shadow-2xl backdrop-blur-md">
          <p className="text-[13px] font-medium leading-snug text-[#F4F4F5]">
            {mission.prompt}
          </p>

          <div className="mt-2.5 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {mission.choices.map((choice, idx) => {
              const isChosen = attempt?.selected_index === idx;
              const isCorrectChoice = idx === mission.correct_choice_index;
              let btnClass =
                "bg-[#1A1C21] text-zinc-300 hover:bg-[#22252D] hover:text-white";
              if (attempt) {
                if (isCorrectChoice) {
                  btnClass =
                    "bg-emerald-500/15 text-emerald-200 ring-1 ring-emerald-500/50";
                } else if (isChosen) {
                  btnClass =
                    "bg-rose-500/15 text-rose-200 ring-1 ring-rose-500/50";
                }
              }

              return (
                <button
                  key={`${mission.id}-${idx}`}
                  type="button"
                  onClick={() => submitPrediction(mission.id, idx)}
                  className={`flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs transition-colors ${btnClass}`}
                >
                  <span className="leading-snug">{choice}</span>
                  {attempt && isCorrectChoice && (
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  )}
                  {attempt && isChosen && !isCorrectChoice && (
                    <XCircle className="h-3.5 w-3.5 shrink-0 text-rose-400" />
                  )}
                </button>
              );
            })}
          </div>

          {attempt && (
            <p className="mt-2 text-xs leading-relaxed text-zinc-400">
              <span
                className={`mr-1.5 font-semibold ${
                  attempt.is_correct ? "text-emerald-400" : "text-amber-300"
                }`}
              >
                {attempt.is_correct ? "Correct:" : "Observed:"}
              </span>
              {mission.explanation}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
