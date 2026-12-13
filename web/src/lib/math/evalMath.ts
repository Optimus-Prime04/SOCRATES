import { compile, type EvalFunction } from "mathjs";
import type {
  ParametricCurve3D,
  SourceEquation,
} from "@contracts/moduleSpec";

const compiledCache = new Map<string, EvalFunction>();

function getCompiled(expr: string): EvalFunction | null {
  const cached = compiledCache.get(expr);
  if (cached) return cached;
  try {
    const fn = compile(expr);
    compiledCache.set(expr, fn);
    return fn;
  } catch {
    return null;
  }
}

export function safeEvalNumber(
  expr: string,
  scope: Record<string, number>,
  fallback = 0,
): number {
  const fn = getCompiled(expr);
  if (!fn) return fallback;
  try {
    const result = fn.evaluate({ ...scope, pi: Math.PI, e: Math.E });
    if (typeof result === "number" && Number.isFinite(result)) {
      return result;
    }
    return fallback;
  } catch {
    return fallback;
  }
}

export function safeEvalVec3(
  exprs: [string, string, string],
  scope: Record<string, number>,
  fallback: [number, number, number] = [0, 0, 0],
): [number, number, number] {
  return [
    safeEvalNumber(exprs[0], scope, fallback[0]),
    safeEvalNumber(exprs[1], scope, fallback[1]),
    safeEvalNumber(exprs[2], scope, fallback[2]),
  ];
}

export interface EvaluatedEquation {
  id: string;
  label: string;
  latex: string;
  expr: string;
  output_var: string;
  output_unit: string;
  value: number | null;
}

export function evaluateSourceEquations(
  equations: SourceEquation[],
  params: Record<string, number>,
): EvaluatedEquation[] {
  const scope: Record<string, number> = { ...params };
  return equations.map((eq) => {
    const fn = getCompiled(eq.expr);
    let value: number | null = null;
    if (fn) {
      try {
        const raw = fn.evaluate({ ...scope, pi: Math.PI, e: Math.E });
        if (typeof raw === "number" && Number.isFinite(raw)) {
          value = raw;
          scope[eq.output_var] = raw;
        }
      } catch {
        value = null;
      }
    }
    return {
      id: eq.id,
      label: eq.label,
      latex: eq.latex,
      expr: eq.expr,
      output_var: eq.output_var,
      output_unit: eq.output_unit,
      value,
    };
  });
}

export function sampleParametricCurve(
  curve: ParametricCurve3D,
  params: Record<string, number>,
): Array<[number, number, number]> {
  const tMin = safeEvalNumber(curve.t_min_expr, params, 0);
  const tMax = safeEvalNumber(curve.t_max_expr, params, 1);
  const steps = Math.max(2, Math.min(300, curve.samples));
  const points: Array<[number, number, number]> = [];

  for (let i = 0; i < steps; i++) {
    const u = i / (steps - 1);
    const t = tMin + u * (tMax - tMin);
    const scope = { ...params, t, progress: u };
    points.push([
      safeEvalNumber(curve.x_expr, scope, 0),
      safeEvalNumber(curve.y_expr, scope, 0),
      safeEvalNumber(curve.z_expr, scope, 0),
    ]);
  }
  return points;
}
