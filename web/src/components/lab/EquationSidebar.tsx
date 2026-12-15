"use client";

import React, { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import katex from "katex";
import { BookOpen, Lock, Maximize2, RotateCcw, Sparkles, X } from "lucide-react";
import { getWhatIfScenariosForModule } from "@/lib/curriculumScenarios";
import { evaluateSourceEquations } from "@/lib/math/evalMath";
import { useStudioStore } from "@/store/useStudioStore";

function LatexFormula({ latex }: { latex: string }) {
  const html = useMemo(() => {
    try {
      return katex.renderToString(latex, {
        throwOnError: false,
        displayMode: false,
      });
    } catch {
      return latex;
    }
  }, [latex]);

  return (
    <span
      className="text-xs text-zinc-200"
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

export function EquationSidebar() {
  const moduleSpec = useStudioStore((s) => s.module_spec);
  const labParams = useStudioStore((s) => s.lab_params);
  const previousLabParams = useStudioStore((s) => s.previous_lab_params);
  const lastParamSource = useStudioStore((s) => s.last_param_source);
  const highlightedVariable = useStudioStore((s) => s.highlighted_variable);
  const paramChangeReason = useStudioStore((s) => s.param_change_reason);
  const hoveredNodeId = useStudioStore((s) => s.hovered_node_id);
  const selectedNodeId = useStudioStore((s) => s.selected_node_id);
  const missionLocked = useStudioStore((s) => s.mission_locked);
  const setManualParam = useStudioStore((s) => s.setManualParam);
  const applyScenarioPreset = useStudioStore((s) => s.applyScenarioPreset);
  const resetLabParams = useStudioStore((s) => s.resetLabParams);
  const [photoZoomOpen, setPhotoZoomOpen] = useState(false);

  const scenarios = useMemo(
    () => getWhatIfScenariosForModule(moduleSpec),
    [moduleSpec],
  );

  const evaluatedEquations = useMemo(
    () => evaluateSourceEquations(moduleSpec.source_equations, labParams),
    [moduleSpec.source_equations, labParams],
  );

  const nodeLinkedVars = useMemo(() => {
    const activeNodeId = hoveredNodeId ?? selectedNodeId;
    if (!activeNodeId) return new Set<string>();
    const node = moduleSpec.concept_graph.nodes.find(
      (n) => n.id === activeNodeId,
    );
    return new Set(node?.linked_vars ?? []);
  }, [hoveredNodeId, moduleSpec.concept_graph.nodes, selectedNodeId]);

  return (
    <aside
      aria-label="Source Textbook, Equations and Variables"
      className="flex h-full flex-col gap-2.5 overflow-y-auto rounded-2xl border border-white/[0.07] bg-[#141519] p-3 text-[#F4F4F5]"
    >
      {/* Textbook Context / Diagram Preview */}
      <div className="rounded-xl bg-[#1A1C21] p-2.5">
        <div className="mb-1 flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#F4F4F5]">
            <BookOpen className="h-3.5 w-3.5 text-zinc-400" />
            Source notes
          </span>
          <span className="rounded-full bg-emerald-500/12 px-2 py-0.5 text-[10px] font-medium text-emerald-300">
            Verified
          </span>
        </div>

        {moduleSpec.source_image_url && (
          <div className="group relative mb-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={moduleSpec.source_image_url}
              alt="Uploaded textbook diagram"
              onClick={() => setPhotoZoomOpen(true)}
              className="max-h-32 w-full cursor-zoom-in rounded-lg bg-[#141519] object-contain"
            />
            <button
              type="button"
              onClick={() => setPhotoZoomOpen(true)}
              aria-label="Zoom textbook diagram"
              className="absolute right-1.5 top-1.5 rounded-md bg-black/70 p-1 text-zinc-200 opacity-0 transition-opacity group-hover:opacity-100"
            >
              <Maximize2 className="h-3 w-3" />
            </button>
          </div>
        )}

        {photoZoomOpen &&
          moduleSpec.source_image_url &&
          typeof document !== "undefined" &&
          createPortal(
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Textbook Diagram Zoom"
              onClick={() => setPhotoZoomOpen(false)}
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-6 backdrop-blur-sm"
            >
              <div
                onClick={(ev) => ev.stopPropagation()}
                className="relative max-h-[90vh] max-w-3xl overflow-hidden rounded-2xl border border-white/15 bg-[#141519] p-3"
              >
                <button
                  type="button"
                  onClick={() => setPhotoZoomOpen(false)}
                  aria-label="Close photo zoom"
                  className="absolute right-3 top-3 rounded-lg bg-black/70 p-1.5 text-zinc-200 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={moduleSpec.source_image_url}
                  alt="Zoomed uploaded textbook diagram"
                  className="max-h-[82vh] w-auto rounded-lg object-contain"
                />
              </div>
            </div>,
            document.body,
          )}

        <p className="text-xs leading-relaxed text-zinc-400">
          {moduleSpec.source_excerpt ??
            `${moduleSpec.title} — ${moduleSpec.subject}`}
        </p>
      </div>

      {/* Live Equations */}
      <div>
        <h2 className="mb-2 text-xs font-semibold text-zinc-300">
          Equations
        </h2>
        <div className="space-y-1.5">
          {evaluatedEquations.map((eq) => (
            <div
              key={`${moduleSpec.module_id}-${eq.id}`}
              className="flex items-center justify-between gap-3 rounded-xl bg-[#1A1C21] px-3 py-2"
            >
              <div className="min-w-0 flex-1">
                <div className="text-[11px] font-medium text-zinc-400">
                  {eq.label}
                </div>
                <div className="overflow-x-auto pt-0.5">
                  <LatexFormula latex={eq.latex} />
                </div>
              </div>
              <span className="inline-flex shrink-0 items-baseline gap-1 whitespace-nowrap font-medium tabular-nums">
                <span className="text-[13px] font-semibold text-[#F4F4F5]">
                  {eq.value !== null ? eq.value.toFixed(2) : "—"}
                </span>
                <span className="text-[11px] text-zinc-400">
                  {eq.output_unit}
                </span>
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* What-If Quick Experiment Scenarios */}
      {scenarios.length > 0 && (
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <h2 className="inline-flex items-center gap-1 text-xs font-semibold text-zinc-300">
              <Sparkles className="h-3 w-3 text-[#60A5FA]" />
              What-If Experiments
            </h2>
            <span className="text-[10px] text-zinc-500">1-click compare</span>
          </div>
          <div className="grid grid-cols-3 gap-1">
            {scenarios.map((sc) => {
              const isActive = Object.entries(sc.params).every(
                ([k, v]) => Math.abs((labParams[k] ?? v) - v) < 0.05,
              );
              return (
                <button
                  key={sc.id}
                  type="button"
                  disabled={missionLocked}
                  onClick={() =>
                    applyScenarioPreset(sc.params, sc.highlight_var, sc.reason)
                  }
                  className={`flex flex-col items-start rounded-lg px-2 py-1.5 text-left transition-all disabled:cursor-not-allowed disabled:opacity-45 ${
                    isActive
                      ? "bg-[#1F2536] ring-1 ring-[#0266FF]/75 text-white"
                      : "bg-[#1A1C21] text-zinc-300 hover:bg-[#22252F] hover:text-white"
                  }`}
                >
                  <span className="w-full truncate text-[10.5px] font-semibold leading-tight">
                    {sc.label}
                  </span>
                  <span className="mt-0.5 text-[9.5px] text-zinc-400">
                    {sc.badge}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Parameter Sliders */}
      <div className="flex-1">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h2 className="text-xs font-semibold text-zinc-300">
            Variables
          </h2>
          <div className="flex items-center gap-1.5">
            {lastParamSource === "voice_agent" && (
              <span className="rounded-full bg-[#0266FF]/18 px-2 py-0.5 text-[10.5px] font-medium text-[#60A5FA]">
                Socrates adjusted
              </span>
            )}
            {missionLocked && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10.5px] font-medium text-amber-300">
                <Lock className="h-3 w-3" />
                Predict first
              </span>
            )}
            <button
              type="button"
              onClick={resetLabParams}
              title="Reset variables to defaults"
              className="inline-flex items-center gap-1 rounded-full bg-[#1C1E24] px-2 py-0.5 text-[11px] font-medium text-zinc-400 transition-colors hover:bg-[#252832] hover:text-zinc-200"
            >
              <RotateCcw className="h-2.5 w-2.5" />
              Reset
            </button>
          </div>
        </div>

        {paramChangeReason && (
          <p className="mb-2 rounded-xl border border-[#0266FF]/20 bg-[#0266FF]/10 px-3 py-2 text-[11px] leading-snug text-zinc-200">
            {paramChangeReason}
          </p>
        )}

        <div className="space-y-2">
          {moduleSpec.variables.map((variable) => {
            const val = labParams[variable.id] ?? variable.default;
            const prevVal = previousLabParams?.[variable.id];
            const changedFromPrev =
              typeof prevVal === "number" && Math.abs(prevVal - val) >= 0.01;
            const isHighlighted =
              highlightedVariable === variable.id ||
              nodeLinkedVars.has(variable.id);
            return (
              <div
                key={variable.id}
                className={`rounded-xl px-3 py-2.5 transition-colors ${
                  isHighlighted
                    ? "bg-[#1F2430] ring-1 ring-[#0266FF]/60"
                    : "bg-[#1A1C21]"
                }`}
              >
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="font-medium text-zinc-200">
                    {variable.label}{" "}
                    <span className="text-zinc-500">({variable.symbol})</span>
                  </span>
                  <span className="flex items-center gap-1.5 font-semibold tabular-nums text-[#F4F4F5]">
                    {changedFromPrev && (
                      <span className="text-[10px] font-normal text-zinc-400 line-through">
                        {prevVal}
                      </span>
                    )}
                    <span>
                      {val}{" "}
                      <span className="font-normal text-zinc-400">
                        {variable.unit}
                      </span>
                    </span>
                  </span>
                </div>
                <input
                  type="range"
                  aria-label={variable.label}
                  disabled={missionLocked}
                  min={variable.min}
                  max={variable.max}
                  step={variable.step}
                  value={val}
                  onChange={(e) =>
                    setManualParam(variable.id, Number(e.target.value))
                  }
                  style={{ accentColor: "var(--accent-primary, #0266FF)" }}
                  className="h-1.5 w-full cursor-pointer disabled:cursor-not-allowed disabled:opacity-45"
                />
                <div className="mt-1 flex justify-between text-[10px] text-zinc-500">
                  <span>
                    {variable.min} {variable.unit}
                  </span>
                  <span>
                    {variable.max} {variable.unit}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </aside>
  );
}
