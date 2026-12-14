import { compile, parse, type MathNode } from "mathjs";
import type { UnifiedModuleSpec } from "@contracts/moduleSpec";

const ALLOWED_MATH_FUNCTIONS = new Set([
  "sin",
  "cos",
  "tan",
  "asin",
  "acos",
  "atan",
  "sqrt",
  "exp",
  "log",
  "abs",
  "Abs",
  "min",
  "max",
  "pow",
]);

const ALLOWED_CONSTANTS = new Set(["pi", "PI", "e", "E"]);

const ALLOWED_NODE_TYPES = new Set([
  "OperatorNode",
  "SymbolNode",
  "FunctionNode",
  "ConstantNode",
  "ParenthesisNode",
]);

export interface EquationCheckResult {
  equation_id: string;
  label: string;
  expr: string;
  valid: boolean;
  free_symbols: string[];
  default_value: number | null;
  error: string | null;
}

export interface NodeVerificationReport {
  passed: boolean;
  engine: "node-mathjs";
  equation_results: EquationCheckResult[];
  errors: string[];
  warnings: string[];
}

function validateAstSymbols(
  expr: string,
  allowedVars: Set<string>,
): { symbols: Set<string>; ast: MathNode } {
  const ast = parse(expr);
  const symbols = new Set<string>();

  ast.traverse((node, _path, parent) => {
    if (!ALLOWED_NODE_TYPES.has(node.type)) {
      throw new Error(
        `Disallowed syntax in expression '${expr}': ${node.type}`,
      );
    }

    if (node.type === "FunctionNode") {
      const fnNode = node as unknown as { fn?: { name?: string } };
      const fnName = fnNode.fn?.name ?? "";
      if (!ALLOWED_MATH_FUNCTIONS.has(fnName)) {
        throw new Error(`Disallowed function '${fnName}' in '${expr}'`);
      }
      return;
    }

    if (node.type === "SymbolNode") {
      const symNode = node as unknown as { name: string };
      // Skip function callee symbol inside FunctionNode
      if (parent?.type === "FunctionNode") {
        const pFn = parent as unknown as { fn?: unknown };
        if (pFn.fn === node) {
          return;
        }
      }
      const name = symNode.name;
      if (ALLOWED_CONSTANTS.has(name)) {
        return;
      }
      if (!allowedVars.has(name)) {
        throw new Error(`Undeclared symbol '${name}' in '${expr}'`);
      }
      symbols.add(name);
    }
  });

  return { symbols, ast };
}

function evalWithScope(expr: string, scope: Record<string, number>): number {
  const compiled = compile(expr);
  const val = compiled.evaluate({
    ...scope,
    pi: Math.PI,
    PI: Math.PI,
    e: Math.E,
    E: Math.E,
  });
  if (typeof val !== "number" || !Number.isFinite(val)) {
    throw new Error(`Expression '${expr}' evaluated to non-finite value`);
  }
  return val;
}

/** Deterministic Node.js mathjs AST & numeric sample verifier (zero Python/eval). */
export function verifyModuleMathNode(
  spec: UnifiedModuleSpec,
): NodeVerificationReport {
  const errors: string[] = [];
  const warnings: string[] = [];
  const equationResults: EquationCheckResult[] = [];

  const declaredVars = new Set(spec.variables.map((v) => v.id));
  const defaultScope: Record<string, number> = {};

  for (const v of spec.variables) {
    if (v.min >= v.max) {
      errors.push(
        `Variable '${v.id}' has min (${v.min}) >= max (${v.max}).`,
      );
    }
    if (v.default < v.min || v.default > v.max) {
      warnings.push(
        `Variable '${v.id}' default (${v.default}) clamped outside [${v.min}, ${v.max}].`,
      );
    }
    defaultScope[v.id] = v.default;
  }

  const cumulativeVars = new Set(declaredVars);
  const cumulativeScope: Record<string, number> = { ...defaultScope };

  for (const eq of spec.source_equations) {
    let valid = true;
    let defaultVal: number | null = null;
    let errText: string | null = null;
    let freeSymbols: string[] = [];

    try {
      const { symbols } = validateAstSymbols(eq.expr, cumulativeVars);
      freeSymbols = Array.from(symbols).sort();
      defaultVal = Number(evalWithScope(eq.expr, cumulativeScope).toFixed(6));

      // Verify min/default/max combinations for free variables
      const varied = freeSymbols.filter((sym) =>
        spec.variables.some((v) => v.id === sym),
      );
      if (varied.length > 0 && varied.length <= 3) {
        const varMap = new Map(spec.variables.map((v) => [v.id, v]));
        const valueLists = varied.map((sym) => {
          const def = varMap.get(sym)!;
          return [def.min, def.default, def.max];
        });

        const checkCombos = (
          depth: number,
          sampleScope: Record<string, number>,
        ) => {
          if (depth === varied.length) {
            evalWithScope(eq.expr, sampleScope);
            return;
          }
          const sym = varied[depth];
          for (const val of valueLists[depth]) {
            checkCombos(depth + 1, { ...sampleScope, [sym]: val });
          }
        };
        checkCombos(0, cumulativeScope);
      }

      cumulativeScope[eq.output_var] = defaultVal;
      cumulativeVars.add(eq.output_var);
    } catch (err) {
      valid = false;
      errText = err instanceof Error ? err.message : String(err);
      errors.push(`Equation '${eq.id}': ${errText}`);
    }

    equationResults.push({
      equation_id: eq.id,
      label: eq.label,
      expr: eq.expr,
      valid,
      free_symbols: freeSymbols,
      default_value: defaultVal,
      error: errText,
    });
  }

  const sceneVars = new Set(declaredVars);
  sceneVars.add("progress");
  const sceneScope: Record<string, number> = { ...defaultScope, progress: 0.5 };

  const verifyVec3Exprs = (
    kind: string,
    id: string,
    exprs: [string, string, string] | null | undefined,
  ) => {
    if (!exprs) return;
    for (const componentExpr of exprs) {
      try {
        validateAstSymbols(componentExpr, sceneVars);
        evalWithScope(componentExpr, sceneScope);
      } catch (err) {
        errors.push(
          `${kind} '${id}': ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }
  };

  for (const part of spec.scene_3d_spec.parts) {
    verifyVec3Exprs("3D part position_expr", part.id, part.position_expr);
    verifyVec3Exprs("3D part rotation_expr", part.id, part.rotation_expr);
    verifyVec3Exprs("3D part scale_expr", part.id, part.scale_expr);
  }

  for (const arrow of spec.scene_3d_spec.vector_arrows) {
    verifyVec3Exprs("Vector arrow origin_expr", arrow.id, arrow.origin_expr);
    verifyVec3Exprs(
      "Vector arrow direction_expr",
      arrow.id,
      arrow.direction_expr,
    );
  }

  for (const curve of spec.scene_3d_spec.parametric_curves) {
    const curveVars = new Set(sceneVars);
    curveVars.add("t");
    const curveScope: Record<string, number> = { ...sceneScope, t: 0.5 };
    for (const exprText of [
      curve.t_min_expr,
      curve.t_max_expr,
      curve.x_expr,
      curve.y_expr,
      curve.z_expr,
    ]) {
      try {
        validateAstSymbols(exprText, curveVars);
        evalWithScope(exprText, curveScope);
      } catch (err) {
        errors.push(
          `Parametric curve '${curve.id}': ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }
  }

  for (const callout of spec.scene_3d_spec.callout_labels) {
    verifyVec3Exprs("Callout position_expr", callout.id, callout.position_expr);
    if (callout.value_expr) {
      try {
        validateAstSymbols(callout.value_expr, sceneVars);
        evalWithScope(callout.value_expr, sceneScope);
      } catch (err) {
        errors.push(
          `Callout '${callout.id}': ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }
  }

  return {
    passed: errors.length === 0,
    engine: "node-mathjs",
    equation_results: equationResults,
    errors,
    warnings,
  };
}
