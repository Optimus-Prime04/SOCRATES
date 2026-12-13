"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  SandpackLayout,
  SandpackPreview,
  SandpackProvider,
} from "@codesandbox/sandpack-react";
import { Activity, Code2, GitCompare, RefreshCw, ShieldAlert } from "lucide-react";
import type { UnifiedModuleSpec } from "@contracts/moduleSpec";
import {
  evaluateSourceEquations,
  safeEvalNumber,
  sampleParametricCurve,
} from "@/lib/math/evalMath";
import { useStudioStore } from "@/store/useStudioStore";

const BACKEND_URL =
  process.env.NEXT_PUBLIC_BACKEND_URL ?? "http://127.0.0.1:8000";

const MAX_REPAIR_ATTEMPTS = 2;

/**
 * Builds a deterministic, crash-proof interactive 2D Canvas/Plot Sandpack React app
 * directly from any UnifiedModuleSpec when no custom Sandpack code was supplied.
 */
export function buildDefault2DLabCode(spec: UnifiedModuleSpec): string {
  const safeSpec = JSON.stringify({
    module_id: spec.module_id,
    title: spec.title,
    theme_palette: spec.theme_palette,
    variables: spec.variables,
    source_equations: spec.source_equations,
    parametric_curves: spec.scene_3d_spec.parametric_curves,
  });

  return `import React, { useEffect, useMemo, useRef, useState } from "react";

const SPEC = ${safeSpec};

function safeEval(expr, scope) {
  try {
    const keys = [...Object.keys(scope), "pi", "e", "sin", "cos", "tan", "sqrt", "abs", "exp", "log"];
    const vals = [...Object.values(scope), Math.PI, Math.E, Math.sin, Math.cos, Math.tan, Math.sqrt, Math.abs, Math.exp, Math.log];
    const jsExpr = expr.replace(/\\^/g, "**");
    const fn = new Function(...keys, "return (" + jsExpr + ");");
    const out = fn(...vals);
    return Number.isFinite(out) ? out : 0;
  } catch {
    return 0;
  }
}

export default function App() {
  const initial = {};
  for (const v of SPEC.variables) initial[v.id] = v.default;
  const [params, setParams] = useState(initial);
  const canvasRef = useRef(null);

  useEffect(() => {
    window.parent.postMessage({ type: "LAB_READY", module_id: SPEC.module_id }, "*");
    const onMsg = (ev) => {
      if (ev.data && ev.data.type === "LAB_SET_PARAMS" && ev.data.params) {
        setParams((prev) => ({ ...prev, ...ev.data.params }));
      }
    };
    const onErr = (ev) => {
      window.parent.postMessage({
        type: "LAB_RUNTIME_ERROR",
        error: ev.message || "Runtime error",
        stack: ev.error?.stack || "",
      }, "*");
    };
    window.addEventListener("message", onMsg);
    window.addEventListener("error", onErr);
    return () => {
      window.removeEventListener("message", onMsg);
      window.removeEventListener("error", onErr);
    };
  }, []);

  const outputs = useMemo(() => {
    const scope = { ...params };
    return SPEC.source_equations.map((eq) => {
      const val = safeEval(eq.expr, scope);
      scope[eq.output_var] = val;
      return { label: eq.label, varName: eq.output_var, val, unit: eq.output_unit };
    });
  }, [params]);

  useEffect(() => {
    window.parent.postMessage({ type: "LAB_TELEMETRY", outputs }, "*");
  }, [outputs]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.fillStyle = "#0B0F19";
    ctx.fillRect(0, 0, w, h);

    // Subtle grid
    ctx.strokeStyle = "#1F2937";
    ctx.lineWidth = 1;
    for (let x = 40; x < w; x += 40) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
    for (let y = 40; y < h; y += 40) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }

    const curve = SPEC.parametric_curves[0];
    if (!curve) return;
    const tMin = safeEval(curve.t_min_expr, params);
    const tMax = Math.max(tMin + 0.01, safeEval(curve.t_max_expr, params));
    const pts = [];
    for (let i = 0; i < 80; i++) {
      const u = i / 79;
      const t = tMin + u * (tMax - tMin);
      const x = safeEval(curve.x_expr, { ...params, t, progress: u });
      const y = safeEval(curve.y_expr, { ...params, t, progress: u });
      pts.push([x, y]);
    }

    const xs = pts.map((p) => p[0]);
    const ys = pts.map((p) => p[1]);
    const minX = Math.min(...xs);
    const maxX = Math.max(minX + 0.1, ...xs);
    const minY = Math.min(0, ...ys);
    const maxY = Math.max(minY + 0.1, ...ys);

    ctx.strokeStyle = SPEC.theme_palette.accent_primary;
    ctx.lineWidth = 3;
    ctx.beginPath();
    pts.forEach(([x, y], idx) => {
      const px = 36 + ((x - minX) / (maxX - minX)) * (w - 72);
      const py = h - 36 - ((y - minY) / (maxY - minY)) * (h - 72);
      if (idx === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.stroke();
  }, [params]);

  return (
    <div style={{ background: "#0B0F19", color: "#F8FAFC", minHeight: "100vh", padding: 14, fontFamily: "system-ui, sans-serif" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
        <strong style={{ fontSize: 14 }}>{SPEC.title} — 2D Precision Plot</strong>
        <span style={{ fontSize: 11, color: SPEC.theme_palette.accent_primary }}>Synced via LAB_SET_PARAMS</span>
      </div>
      <canvas ref={canvasRef} width={560} height={260} style={{ width: "100%", borderRadius: 10, border: "1px solid #1F2937" }} />
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))", gap: 8, marginTop: 10 }}>
        {outputs.map((o) => (
          <div key={o.varName} style={{ background: "#111827", border: "1px solid #1F2937", borderRadius: 8, padding: "8px 10px" }}>
            <div style={{ fontSize: 11, color: "#94A3B8" }}>{o.label}</div>
            <div style={{ fontSize: 14, fontWeight: 700, color: SPEC.theme_palette.emissive_glow }}>
              {o.val.toFixed(2)} {o.unit}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
`;
}

export function repairLabCodeLocally(moduleSpec: UnifiedModuleSpec): string {
  return buildDefault2DLabCode(moduleSpec);
}

interface PlottedSeries {
  id: string;
  label: string;
  color: string;
  points: Array<[number, number]>;
}

function extractModuleSeries(
  spec: UnifiedModuleSpec,
  params: Record<string, number>,
): { series: PlottedSeries[]; xLabel: string; yLabel: string } {
  const curves = spec.scene_3d_spec.parametric_curves;
  if (curves.length > 0) {
    return {
      series: curves.map((c) => ({
        id: c.id,
        label: c.label,
        color: c.color,
        points: sampleParametricCurve(c, params).map(([x, y]) => [x, y]),
      })),
      xLabel: curves[0]?.label ?? "X Axis",
      yLabel: spec.source_equations[0]?.output_var ?? "Response",
    };
  }

  const primaryVar = spec.variables[0];
  const primaryEq = spec.source_equations[0];
  if (!primaryVar || !primaryEq) {
    return { series: [], xLabel: "Parameter", yLabel: "Output" };
  }

  const pts: Array<[number, number]> = [];
  for (let i = 0; i < 64; i++) {
    const x = primaryVar.min + (i / 63) * (primaryVar.max - primaryVar.min);
    const y = safeEvalNumber(primaryEq.expr, { ...params, [primaryVar.id]: x }, 0);
    pts.push([x, y]);
  }
  return {
    series: [
      {
        id: `${primaryEq.id}-sweep`,
        label: `${primaryEq.label} vs ${primaryVar.symbol}`,
        color: spec.theme_palette.accent_primary,
        points: pts,
      },
    ],
    xLabel: `${primaryVar.label} (${primaryVar.unit})`,
    yLabel: `${primaryEq.output_var} (${primaryEq.output_unit})`,
  };
}

function InstantPrecisionPlot({
  spec,
  params,
  previousParams,
}: {
  spec: UnifiedModuleSpec;
  params: Record<string, number>;
  previousParams: Record<string, number> | null;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const primary = useMemo(
    () => extractModuleSeries(spec, params),
    [params, spec],
  );
  const ghost = useMemo(
    () => (previousParams ? extractModuleSeries(spec, previousParams) : null),
    [previousParams, spec],
  );
  const outputs = useMemo(
    () => evaluateSourceEquations(spec.source_equations, params),
    [params, spec.source_equations],
  );

  const bounds = useMemo(() => {
    const allPts = [
      ...primary.series.flatMap((s) => s.points),
      ...(ghost ? ghost.series.flatMap((s) => s.points) : []),
    ];
    if (allPts.length === 0) {
      return { minX: 0, maxX: 1, minY: 0, maxY: 1 };
    }
    const xs = allPts.map((p) => p[0]);
    const ys = allPts.map((p) => p[1]);
    const minX = Math.min(...xs);
    const maxX = Math.max(minX + 0.05, ...xs);
    const minY = Math.min(0, ...ys);
    const maxY = Math.max(minY + 0.05, ...ys);
    return { minX, maxX, minY, maxY };
  }, [ghost, primary]);

  const W = 640;
  const H = 260;
  const PAD_L = 44;
  const PAD_R = 16;
  const PAD_T = 16;
  const PAD_B = 28;
  const plotW = W - PAD_L - PAD_R;
  const plotH = H - PAD_T - PAD_B;

  const toSvg = useCallback(
    ([x, y]: [number, number]): [number, number] => [
      PAD_L + ((x - bounds.minX) / (bounds.maxX - bounds.minX)) * plotW,
      PAD_T + plotH - ((y - bounds.minY) / (bounds.maxY - bounds.minY)) * plotH,
    ],
    [bounds.maxX, bounds.maxY, bounds.minX, bounds.minY, plotH, plotW],
  );

  const buildPath = (pts: Array<[number, number]>) =>
    pts
      .map((pt, i) => {
        const [sx, sy] = toSvg(pt);
        return `${i === 0 ? "M" : "L"}${sx.toFixed(1)} ${sy.toFixed(1)}`;
      })
      .join(" ");

  const firstSeries = primary.series[0];
  const inspectedPt =
    firstSeries &&
    hoverIdx !== null &&
    hoverIdx >= 0 &&
    hoverIdx < firstSeries.points.length
      ? firstSeries.points[hoverIdx]
      : null;
  const inspectedSvg = inspectedPt ? toSvg(inspectedPt) : null;

  return (
    <div className="flex h-full flex-col justify-between gap-2.5 overflow-y-auto bg-[#0D0E12] p-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex flex-wrap items-center gap-2">
          {primary.series.map((s) => (
            <span
              key={s.id}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#181A20] px-2.5 py-0.5 text-zinc-200"
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: s.color }}
              />
              {s.label}
            </span>
          ))}
          {ghost && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#181A20] px-2.5 py-0.5 text-zinc-400">
              <GitCompare className="h-3 w-3" />
              Ghost Baseline
            </span>
          )}
        </div>
        {inspectedPt && (
          <span className="rounded-md bg-[#181B24] px-2 py-0.5 font-mono text-[10.5px] text-sky-300">
            x={inspectedPt[0].toFixed(2)} · y={inspectedPt[1].toFixed(2)}
          </span>
        )}
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full flex-1 rounded-xl border border-white/[0.07] bg-[#0B0C0E]"
        role="img"
        aria-label={`${spec.title} 2D plot`}
        onPointerMove={(e) => {
          if (!firstSeries?.points.length) return;
          const rect = e.currentTarget.getBoundingClientRect();
          const relX = ((e.clientX - rect.left) / Math.max(1, rect.width)) * W;
          const frac = Math.min(1, Math.max(0, (relX - PAD_L) / plotW));
          setHoverIdx(Math.round(frac * (firstSeries.points.length - 1)));
        }}
        onPointerLeave={() => setHoverIdx(null)}
      >
        {[0, 0.25, 0.5, 0.75, 1].map((t) => {
          const yPx = PAD_T + t * plotH;
          const yVal = bounds.maxY - t * (bounds.maxY - bounds.minY);
          return (
            <g key={`gy-${t}`}>
              <line
                x1={PAD_L}
                y1={yPx}
                x2={W - PAD_R}
                y2={yPx}
                stroke="rgba(255,255,255,0.06)"
                strokeDasharray="3 3"
              />
              <text
                x={PAD_L - 6}
                y={yPx + 3}
                textAnchor="end"
                fill="#71717A"
                fontSize="9"
              >
                {yVal.toFixed(1)}
              </text>
            </g>
          );
        })}

        {[0, 0.5, 1].map((t) => {
          const xPx = PAD_L + t * plotW;
          const xVal = bounds.minX + t * (bounds.maxX - bounds.minX);
          return (
            <g key={`gx-${t}`}>
              <line
                x1={xPx}
                y1={PAD_T}
                x2={xPx}
                y2={H - PAD_B}
                stroke="rgba(255,255,255,0.06)"
                strokeDasharray="3 3"
              />
              <text
                x={xPx}
                y={H - 10}
                textAnchor="middle"
                fill="#71717A"
                fontSize="9"
              >
                {xVal.toFixed(1)}
              </text>
            </g>
          );
        })}

        {ghost?.series.map((s) => (
          <path
            key={`ghost-${s.id}`}
            d={buildPath(s.points)}
            fill="none"
            stroke="#94A3B8"
            strokeWidth="2"
            strokeDasharray="6 5"
            opacity="0.7"
          />
        ))}

        {primary.series.map((s) => (
          <path
            key={s.id}
            d={buildPath(s.points)}
            fill="none"
            stroke={s.color}
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ))}

        {inspectedSvg && (
          <g>
            <line
              x1={inspectedSvg[0]}
              y1={PAD_T}
              x2={inspectedSvg[0]}
              y2={H - PAD_B}
              stroke="#60A5FA"
              strokeWidth="1"
              strokeDasharray="3 3"
            />
            <circle
              cx={inspectedSvg[0]}
              cy={inspectedSvg[1]}
              r="5"
              fill={spec.theme_palette.emissive_glow}
              stroke="#0B0C0E"
              strokeWidth="2"
            />
          </g>
        )}
      </svg>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {outputs.map((eq) => (
          <div
            key={eq.id}
            className="rounded-xl border border-white/[0.06] bg-[#141519] px-3 py-2"
          >
            <div className="truncate text-[10.5px] text-zinc-400">{eq.label}</div>
            <div className="mt-0.5 text-sm font-semibold tabular-nums text-white">
              {eq.value !== null ? eq.value.toFixed(2) : "—"}{" "}
              <span className="text-[11px] font-normal text-zinc-400">
                {eq.output_unit}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function LabSandbox() {
  const moduleSpec = useStudioStore((s) => s.module_spec);
  const labParams = useStudioStore((s) => s.lab_params);
  const previousLabParams = useStudioStore((s) => s.previous_lab_params);

  const [plotMode, setPlotMode] = useState<"instant" | "sandpack">("instant");
  const [codeOverride, setCodeOverride] = useState<string | null>(null);
  const [healingBadge, setHealingBadge] = useState(false);
  const [healAttempts, setHealAttempts] = useState(0);
  const [telemetryCount, setTelemetryCount] = useState(0);

  const containerRef = useRef<HTMLDivElement>(null);
  const healAttemptsRef = useRef(0);

  const activeCode = useMemo(
    () =>
      codeOverride ??
      moduleSpec.custom_lab_code ??
      buildDefault2DLabCode(moduleSpec),
    [codeOverride, moduleSpec],
  );

  const broadcastParams = useCallback((params: Record<string, number>) => {
    const iframe = containerRef.current?.querySelector("iframe");
    iframe?.contentWindow?.postMessage(
      { type: "LAB_SET_PARAMS", params },
      "*",
    );
  }, []);

  useEffect(() => {
    broadcastParams(labParams);
  }, [broadcastParams, labParams]);

  const handleRuntimeError = useCallback(
    async (errorMessage: string, stackTrace: string) => {
      if (healAttemptsRef.current >= MAX_REPAIR_ATTEMPTS) return;
      healAttemptsRef.current += 1;
      setHealAttempts(healAttemptsRef.current);
      setHealingBadge(true);

      try {
        const res = await fetch(`${BACKEND_URL}/api/modules/repair`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            module_spec: moduleSpec,
            code: activeCode,
            error: errorMessage,
            stack: stackTrace,
          }),
        });
        if (res.ok) {
          const data = (await res.json()) as { repaired_code?: string };
          if (data.repaired_code) {
            setCodeOverride(data.repaired_code);
            return;
          }
        }
        setCodeOverride(repairLabCodeLocally(moduleSpec));
      } catch {
        setCodeOverride(repairLabCodeLocally(moduleSpec));
      } finally {
        setTimeout(() => setHealingBadge(false), 1200);
      }
    },
    [activeCode, moduleSpec],
  );

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const data = event.data as
        | { type?: string; error?: string; stack?: string }
        | undefined;
      if (!data || typeof data.type !== "string") return;
      if (data.type === "LAB_READY") {
        broadcastParams(useStudioStore.getState().lab_params);
      } else if (data.type === "LAB_TELEMETRY") {
        setTelemetryCount((c) => c + 1);
      } else if (data.type === "LAB_RUNTIME_ERROR") {
        void handleRuntimeError(
          data.error ?? "Sandpack runtime error",
          data.stack ?? "",
        );
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [broadcastParams, handleRuntimeError]);

  return (
    <div
      ref={containerRef}
      className="relative flex h-full w-full flex-col overflow-hidden rounded-xl border border-[#1F2937] bg-[#0B0F19]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] bg-[#141519] px-3 py-2 text-[11px] text-zinc-400">
        <div className="flex items-center gap-1.5">
          <div className="flex items-center gap-1 rounded-full bg-[#1C1E24] p-0.5">
            <button
              type="button"
              onClick={() => setPlotMode("instant")}
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                plotMode === "instant"
                  ? "bg-[#0266FF] text-white"
                  : "text-zinc-400 hover:text-white"
              }`}
            >
              <Activity className="h-3 w-3" />
              Precision Plot
            </button>
            <button
              type="button"
              onClick={() => setPlotMode("sandpack")}
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                plotMode === "sandpack"
                  ? "bg-[#2C3140] text-white"
                  : "text-zinc-400 hover:text-white"
              }`}
            >
              <Code2 className="h-3 w-3" />
              Sandpack ({telemetryCount})
            </button>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {healingBadge && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
              <RefreshCw className="h-3 w-3 animate-spin" />
              Self-healing lab... ({healAttempts}/{MAX_REPAIR_ATTEMPTS})
            </span>
          )}
          <button
            type="button"
            onClick={() =>
              void handleRuntimeError(
                "Simulated runtime fault for self-heal verification",
                "at App.tsx:12",
              )
            }
            className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-[#1B1D22] px-2.5 py-0.5 text-[10.5px] text-zinc-300 hover:text-white"
          >
            <ShieldAlert className="h-3 w-3" />
            Test Self-Heal
          </button>
        </div>
      </div>

      {plotMode === "instant" ? (
        <div className="min-h-0 flex-1">
          <InstantPrecisionPlot
            spec={moduleSpec}
            params={labParams}
            previousParams={previousLabParams}
          />
        </div>
      ) : (
        <div className="min-h-0 flex-1 [&_.sp-wrapper]:h-full [&_.sp-layout]:h-full [&_.sp-preview-container]:h-full">
          <SandpackProvider
            template="react"
            theme="dark"
            files={{
              "/App.js": {
                code: activeCode,
                active: true,
              },
            }}
          >
            <SandpackLayout>
              <SandpackPreview
                showNavigator={false}
                showOpenInCodeSandbox={false}
                showRefreshButton={false}
              />
            </SandpackLayout>
          </SandpackProvider>
        </div>
      )}
    </div>
  );
}
