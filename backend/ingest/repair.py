from __future__ import annotations

import json
import os
import re
from typing import Any

import httpx

from contracts.module_spec import UnifiedModuleSpec


def build_clean_fallback_lab_code(spec: UnifiedModuleSpec) -> str:
    """Deterministic crash-proof React 2D canvas lab compiled from UnifiedModuleSpec."""
    safe_spec = json.dumps(
        {
            "module_id": spec.module_id,
            "title": spec.title,
            "theme_palette": spec.theme_palette.model_dump(),
            "variables": [v.model_dump() for v in spec.variables],
            "source_equations": [eq.model_dump() for eq in spec.source_equations],
            "parametric_curves": [
                c.model_dump() for c in spec.scene_3d_spec.parametric_curves
            ],
        }
    )
    return f"""import React, {{ useEffect, useMemo, useRef, useState }} from "react";

const SPEC = {safe_spec};

function safeEval(expr, scope) {{
  try {{
    const keys = [...Object.keys(scope), "pi", "e", "sin", "cos", "tan", "sqrt", "abs", "exp", "log"];
    const vals = [...Object.values(scope), Math.PI, Math.E, Math.sin, Math.cos, Math.tan, Math.sqrt, Math.abs, Math.exp, Math.log];
    const jsExpr = expr.replace(/\\^/g, "**");
    const fn = new Function(...keys, "return (" + jsExpr + ");");
    const out = fn(...vals);
    return Number.isFinite(out) ? out : 0;
  }} catch {{
    return 0;
  }}
}}

export default function App() {{
  const initial = {{}};
  for (const v of SPEC.variables) initial[v.id] = v.default;
  const [params, setParams] = useState(initial);
  const canvasRef = useRef(null);

  useEffect(() => {{
    window.parent.postMessage({{ type: "LAB_READY", module_id: SPEC.module_id }}, "*");
    const onMsg = (ev) => {{
      if (ev.data && ev.data.type === "LAB_SET_PARAMS" && ev.data.params) {{
        setParams((prev) => ({{ ...prev, ...ev.data.params }}));
      }}
    }};
    window.addEventListener("message", onMsg);
    return () => window.removeEventListener("message", onMsg);
  }}, []);

  const outputs = useMemo(() => {{
    const scope = {{ ...params }};
    return SPEC.source_equations.map((eq) => {{
      const val = safeEval(eq.expr, scope);
      scope[eq.output_var] = val;
      return {{ label: eq.label, varName: eq.output_var, val, unit: eq.output_unit }};
    }});
  }}, [params]);

  useEffect(() => {{
    window.parent.postMessage({{ type: "LAB_TELEMETRY", outputs }}, "*");
  }}, [outputs]);

  useEffect(() => {{
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.fillStyle = "#0B0F19";
    ctx.fillRect(0, 0, w, h);
    const curve = SPEC.parametric_curves[0];
    if (!curve) return;
    const tMin = safeEval(curve.t_min_expr, params);
    const tMax = Math.max(tMin + 0.01, safeEval(curve.t_max_expr, params));
    const pts = [];
    for (let i = 0; i < 80; i++) {{
      const u = i / 79;
      const t = tMin + u * (tMax - tMin);
      pts.push([
        safeEval(curve.x_expr, {{ ...params, t, progress: u }}),
        safeEval(curve.y_expr, {{ ...params, t, progress: u }}),
      ]);
    }}
    const xs = pts.map((p) => p[0]);
    const ys = pts.map((p) => p[1]);
    const minX = Math.min(...xs);
    const maxX = Math.max(minX + 0.1, ...xs);
    const minY = Math.min(0, ...ys);
    const maxY = Math.max(minY + 0.1, ...ys);
    ctx.strokeStyle = SPEC.theme_palette.accent_primary;
    ctx.lineWidth = 3;
    ctx.beginPath();
    pts.forEach(([x, y], idx) => {{
      const px = 36 + ((x - minX) / (maxX - minX)) * (w - 72);
      const py = h - 36 - ((y - minY) / (maxY - minY)) * (h - 72);
      if (idx === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }});
    ctx.stroke();
  }}, [params]);

  return (
    <div style={{ background: "#0B0F19", color: "#F8FAFC", minHeight: "100vh", padding: 14, fontFamily: "system-ui, sans-serif" }}>
      <strong style={{ fontSize: 14 }}>{{SPEC.title}} — Self-Healed 2D Plot</strong>
      <canvas ref={{canvasRef}} width={{560}} height={{260}} style={{ width: "100%", marginTop: 10, borderRadius: 10, border: "1px solid #1F2937" }} />
    </div>
  );
}}
"""


async def repair_sandpack_code(
    spec: UnifiedModuleSpec,
    broken_code: str,
    error: str,
    stack: str = "",
) -> dict[str, Any]:
    """Repairs broken Sandpack TSX/JSX code via LLM if configured, else deterministic fallback."""
    openai_key = os.getenv("OPENAI_API_KEY")
    if openai_key:
        try:
            async with httpx.AsyncClient(timeout=20.0) as client:
                resp = await client.post(
                    "https://api.openai.com/v1/chat/completions",
                    headers={"Authorization": f"Bearer {openai_key}"},
                    json={
                        "model": os.getenv("OPENAI_REPAIR_MODEL", "gpt-4o-mini"),
                        "temperature": 0.1,
                        "messages": [
                            {
                                "role": "system",
                                "content": "Fix the React Sandpack file so it runs cleanly without errors, handles window LAB_SET_PARAMS messages, and posts LAB_READY/LAB_TELEMETRY/LAB_RUNTIME_ERROR. Return ONLY code inside a single block.",
                            },
                            {
                                "role": "user",
                                "content": f"Error: {error}\nStack: {stack}\n\nBroken code:\n{broken_code}",
                            },
                        ],
                    },
                )
                if resp.status_code == 200:
                    content = resp.json()["choices"][0]["message"]["content"]
                    match = re.search(r"```(?:jsx|tsx|javascript|js)?\n(.*?)```", content, re.DOTALL)
                    repaired = match.group(1).strip() if match else content.strip()
                    if repaired and "export default" in repaired:
                        return {"repaired_code": repaired, "strategy": "openai_repair"}
        except Exception:
            pass

    return {
        "repaired_code": build_clean_fallback_lab_code(spec),
        "strategy": "deterministic_fallback",
    }
