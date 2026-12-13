from __future__ import annotations

import ast
from itertools import product
import math
from typing import Any

from pydantic import BaseModel
import sympy as sp
from sympy.parsing.sympy_parser import (
    convert_xor,
    parse_expr,
    standard_transformations,
)

from contracts.module_spec import UnifiedModuleSpec

SAFE_SYMPY_LOCALS: dict[str, Any] = {
    "sin": sp.sin,
    "cos": sp.cos,
    "tan": sp.tan,
    "sqrt": sp.sqrt,
    "exp": sp.exp,
    "log": sp.log,
    "abs": sp.Abs,
    "Abs": sp.Abs,
    "pi": sp.pi,
    "E": sp.E,
    "e": sp.E,
}

SAFE_SYMPY_GLOBALS: dict[str, Any] = {
    "__builtins__": {},
    "Integer": sp.Integer,
    "Float": sp.Float,
    "Rational": sp.Rational,
    "Symbol": sp.Symbol,
}

ALLOWED_AST_NODES = (
    ast.Expression,
    ast.BinOp,
    ast.UnaryOp,
    ast.Call,
    ast.Name,
    ast.Load,
    ast.Constant,
    ast.Add,
    ast.Sub,
    ast.Mult,
    ast.Div,
    ast.Pow,
    ast.BitXor,
    ast.USub,
    ast.UAdd,
)

TRANSFORMS = standard_transformations + (convert_xor,)


class EquationCheckResult(BaseModel):
    equation_id: str
    label: str
    expr: str
    valid: bool
    free_symbols: list[str]
    default_value: float | None = None
    error: str | None = None


class VerificationReport(BaseModel):
    passed: bool
    equation_results: list[EquationCheckResult]
    errors: list[str]
    warnings: list[str]


def _validate_expr_ast(expr: str, allowed_names: set[str]) -> None:
    tree = ast.parse(expr, mode="eval")
    for node in ast.walk(tree):
        if not isinstance(node, ALLOWED_AST_NODES):
            raise ValueError(f"Disallowed syntax in expression '{expr}': {type(node).__name__}")
        if isinstance(node, ast.Call):
            if not isinstance(node.func, ast.Name) or node.func.id not in SAFE_SYMPY_LOCALS:
                raise ValueError(f"Disallowed function call in '{expr}'")
        elif isinstance(node, ast.Name) and node.id not in allowed_names:
            raise ValueError(f"Undeclared symbol '{node.id}' in expression '{expr}'")


def _parse_safe_sympy(expr: str, allowed_vars: set[str]) -> tuple[sp.Expr, set[str]]:
    allowed_names = allowed_vars | set(SAFE_SYMPY_LOCALS.keys())
    _validate_expr_ast(expr, allowed_names)

    local_dict = dict(SAFE_SYMPY_LOCALS)
    for var in allowed_vars:
        local_dict[var] = sp.Symbol(var, real=True)

    parsed = parse_expr(
        expr,
        local_dict=local_dict,
        global_dict=SAFE_SYMPY_GLOBALS,
        transformations=TRANSFORMS,
        evaluate=True,
    )
    if not isinstance(parsed, sp.Basic):
        raise ValueError(f"Expression '{expr}' did not parse to a SymPy expression")

    free_names = {str(s) for s in parsed.free_symbols}
    unknown = free_names - allowed_vars
    if unknown:
        raise ValueError(
            f"Expression '{expr}' uses undeclared symbols: {sorted(unknown)}"
        )
    return parsed, free_names


def _eval_numeric(
    sympy_expr: sp.Expr, symbol_map: dict[str, sp.Symbol], values: dict[str, float]
) -> float:
    subs = {symbol_map[k]: float(v) for k, v in values.items() if k in symbol_map}
    result = sympy_expr.evalf(subs=subs)
    if result in (sp.oo, -sp.oo, sp.zoo, sp.nan):
        raise ValueError("Expression produced non-finite SymPy value (oo/zoo/nan)")
    try:
        numeric = complex(result)
    except (TypeError, ValueError) as exc:
        raise ValueError(f"Expression failed numeric conversion: {result}") from exc
    if abs(numeric.imag) > 1e-7:
        raise ValueError(f"Expression produced complex value: {numeric}")
    real_val = float(numeric.real)
    if not math.isfinite(real_val):
        raise ValueError(f"Non-finite float result: {real_val}")
    return real_val


def verify_module_math(spec: UnifiedModuleSpec) -> VerificationReport:
    """
    Deterministically parses every SourceEquation.expr and 3D scene expression
    using SymPy (never eval()), checks declared variable boundaries, and tests
    [min, default, max] sample points for NaN/Inf/division-by-zero.
    """
    var_map = {v.id: v for v in spec.variables}
    declared_vars = set(var_map.keys())
    symbol_map = {name: sp.Symbol(name, real=True) for name in declared_vars}

    equation_results: list[EquationCheckResult] = []
    errors: list[str] = []
    warnings: list[str] = []

    default_point = {v.id: v.default for v in spec.variables}

    for eq in spec.source_equations:
        try:
            parsed, free_names = _parse_safe_sympy(eq.expr, declared_vars)
            default_val = _eval_numeric(parsed, symbol_map, default_point)

            # Evaluate corner grid over referenced variables ([min, default, max])
            used_vars = sorted(free_names)
            if used_vars:
                # Cap grid combinations cleanly for modules with many variables
                sample_lists = [
                    [var_map[name].min, var_map[name].default, var_map[name].max]
                    for name in used_vars[:4]
                ]
                for combo in product(*sample_lists):
                    point = dict(default_point)
                    for name, val in zip(used_vars[:4], combo):
                        point[name] = val
                    _eval_numeric(parsed, symbol_map, point)

            equation_results.append(
                EquationCheckResult(
                    equation_id=eq.id,
                    label=eq.label,
                    expr=eq.expr,
                    valid=True,
                    free_symbols=sorted(free_names),
                    default_value=default_val,
                )
            )
        except Exception as exc:
            err_msg = f"Equation '{eq.id}' ({eq.expr}): {exc}"
            errors.append(err_msg)
            equation_results.append(
                EquationCheckResult(
                    equation_id=eq.id,
                    label=eq.label,
                    expr=eq.expr,
                    valid=False,
                    free_symbols=[],
                    error=str(exc),
                )
            )

    # Verify 3D expression fields allow declared variables + animation progress/t
    scene_vars = declared_vars | {"progress", "t"}
    scene_symbol_map = {name: sp.Symbol(name, real=True) for name in scene_vars}
    scene_default = {**default_point, "progress": 0.5, "t": 0.5}

    scene_exprs: list[tuple[str, str]] = []
    for part in spec.scene_3d_spec.parts:
        for field_name in ("position_expr", "rotation_expr", "scale_expr"):
            triple = getattr(part, field_name)
            if triple:
                for axis_idx, expr in enumerate(triple):
                    scene_exprs.append((f"part:{part.id}.{field_name}[{axis_idx}]", expr))

    for arrow in spec.scene_3d_spec.vector_arrows:
        for axis_idx, expr in enumerate(arrow.origin_expr):
            scene_exprs.append((f"arrow:{arrow.id}.origin[{axis_idx}]", expr))
        for axis_idx, expr in enumerate(arrow.direction_expr):
            scene_exprs.append((f"arrow:{arrow.id}.direction[{axis_idx}]", expr))

    for curve in spec.scene_3d_spec.parametric_curves:
        for field_name in ("t_min_expr", "t_max_expr", "x_expr", "y_expr", "z_expr"):
            scene_exprs.append((f"curve:{curve.id}.{field_name}", getattr(curve, field_name)))

    for callout in spec.scene_3d_spec.callout_labels:
        for axis_idx, expr in enumerate(callout.position_expr):
            scene_exprs.append((f"callout:{callout.id}.pos[{axis_idx}]", expr))
        if callout.value_expr:
            scene_exprs.append((f"callout:{callout.id}.value_expr", callout.value_expr))

    for label, expr in scene_exprs:
        try:
            parsed, _ = _parse_safe_sympy(expr, scene_vars)
            _eval_numeric(parsed, scene_symbol_map, scene_default)
        except Exception as exc:
            errors.append(f"Scene expression {label} ('{expr}'): {exc}")

    return VerificationReport(
        passed=len(errors) == 0,
        equation_results=equation_results,
        errors=errors,
        warnings=warnings,
    )
