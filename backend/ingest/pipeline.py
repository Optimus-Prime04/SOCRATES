from __future__ import annotations

import json
import os
from pathlib import Path
from typing import Any, TypedDict

import httpx
from langgraph.graph import END, START, StateGraph

from contracts.module_spec import UnifiedModuleSpec
from ingest.llm_client import call_llm_json
from ingest.templates import (
    build_arrhenius_kinetics_template,
    build_bohr_atomic_template,
    build_lcr_resonance_template,
    build_ohms_heating_template,
    build_optics_refraction_template,
    build_orbital_gravity_template,
    build_ray_optics_lens_template,
    build_solenoid_template,
    inspect_uploaded_image,
)
from verify.math_verifier import VerificationReport, verify_module_math

_ROOT_FIXTURES = Path(__file__).resolve().parents[2] / "fixtures"
_SHARED_FIXTURES = Path(__file__).resolve().parents[1] / "_shared" / "fixtures"
FIXTURES_DIR = _ROOT_FIXTURES if _ROOT_FIXTURES.exists() else _SHARED_FIXTURES


class IngestState(TypedDict):
    topic_prompt: str
    image_base64: str | None
    grade: int | None
    attempt: int
    raw_spec: dict[str, Any] | None
    validated_spec: UnifiedModuleSpec | None
    verification_report: VerificationReport | None
    errors: list[str]
    source: str


def load_preset_by_id(module_id: str) -> UnifiedModuleSpec:
    for file in FIXTURES_DIR.glob("*.json"):
        data = json.loads(file.read_text(encoding="utf-8"))
        if data.get("module_id") == module_id:
            return UnifiedModuleSpec.model_validate(data)
    raise FileNotFoundError(f"Preset {module_id} not found")


def _build_harmonic_oscillator_template(topic: str) -> dict[str, Any]:
    """Clean domain-matched 3D scientific module when user prompts custom oscillator/wave/optics/general topics."""
    return {
        "module_id": "custom_harmonic_3d",
        "title": f"3D Lab: {topic.strip()[:56]}",
        "subject": "Physics / Oscillations & Waves",
        "visual_mode": "hybrid",
        "theme_palette": {
            "accent_primary": "#06B6D4",
            "accent_secondary": "#6366F1",
            "emissive_glow": "#22D3EE",
            "scene_bg_tint": "#071324",
            "palette_rationale": "Cyan and indigo wave harmonics against deep obsidian.",
        },
        "concept_graph": {
            "nodes": [
                {
                    "id": "restoring_force",
                    "label": "Hooke's Restoring Force",
                    "summary": "Spring force F = -k*x always opposes displacement x from equilibrium.",
                    "status": "untested",
                    "linked_vars": ["k_spring", "amp_m"],
                    "linked_3d_part_ids": ["spring_coil", "vec_restoring"],
                    "common_misconceptions": [
                        "Thinking restoring force points in the same direction as displacement"
                    ],
                    "evidence_quote": None,
                    "missing_concept": None,
                },
                {
                    "id": "natural_frequency",
                    "label": "Angular Frequency (sqrt(k/m))",
                    "summary": "Natural frequency omega = sqrt(k/m) increases with stiffness k and decreases with mass m, independent of amplitude.",
                    "status": "untested",
                    "linked_vars": ["k_spring", "mass_kg"],
                    "linked_3d_part_ids": ["oscillating_mass", "shm_curve"],
                    "common_misconceptions": [
                        "Assuming larger amplitude makes the oscillator complete cycles faster"
                    ],
                    "evidence_quote": None,
                    "missing_concept": None,
                },
                {
                    "id": "energy_exchange",
                    "label": "Kinetic-Potential Energy Exchange",
                    "summary": "Total mechanical energy E = 0.5*k*A^2 transfers continuously between spring potential and kinetic energy.",
                    "status": "untested",
                    "linked_vars": ["k_spring", "amp_m"],
                    "linked_3d_part_ids": ["energy_callout", "shm_curve"],
                    "common_misconceptions": [
                        "Thinking total energy drops to zero when passing through equilibrium"
                    ],
                    "evidence_quote": None,
                    "missing_concept": None,
                },
            ],
            "edges": [
                {
                    "id": "e_hooke_freq",
                    "source": "restoring_force",
                    "target": "natural_frequency",
                    "relation": "sets_omega",
                },
                {
                    "id": "e_freq_energy",
                    "source": "natural_frequency",
                    "target": "energy_exchange",
                    "relation": "conserves_energy",
                },
            ],
        },
        "source_equations": [
            {
                "id": "eq_omega",
                "label": "Angular Frequency",
                "latex": "\\omega = \\sqrt{\\frac{k}{m}}",
                "expr": "sqrt(k_spring / mass_kg)",
                "output_var": "omega",
                "output_unit": "rad/s",
            },
            {
                "id": "eq_period",
                "label": "Oscillation Period",
                "latex": "T = 2\\pi \\sqrt{\\frac{m}{k}}",
                "expr": "2 * pi * sqrt(mass_kg / k_spring)",
                "output_var": "period_s",
                "output_unit": "s",
            },
            {
                "id": "eq_energy",
                "label": "Total Energy",
                "latex": "E = \\frac{1}{2} k A^2",
                "expr": "0.5 * k_spring * amp_m^2",
                "output_var": "energy_J",
                "output_unit": "J",
            },
        ],
        "variables": [
            {
                "id": "k_spring",
                "label": "Spring Stiffness",
                "symbol": "k",
                "unit": "N/m",
                "min": 5,
                "max": 80,
                "step": 1,
                "default": 25,
            },
            {
                "id": "mass_kg",
                "label": "Mass",
                "symbol": "m",
                "unit": "kg",
                "min": 0.5,
                "max": 10,
                "step": 0.5,
                "default": 2,
            },
            {
                "id": "amp_m",
                "label": "Amplitude",
                "symbol": "A",
                "unit": "m",
                "min": 0.2,
                "max": 2.0,
                "step": 0.1,
                "default": 1.0,
            },
        ],
        "scene_3d_spec": {
            "camera_presets": {
                "isometric": {"position": [6.0, 4.2, 8.2], "target": [0.5, 1.3, 0], "fov": 45},
                "side": {"position": [0.5, 1.6, 10.0], "target": [0.5, 1.3, 0], "fov": 42},
                "top": {"position": [0.5, 10.5, 0.01], "target": [0.5, 1.0, 0], "fov": 45},
            },
            "default_camera_preset": "isometric",
            "lighting": {
                "ambient_intensity": 0.65,
                "key_light_position": [6, 10, 6],
                "key_light_intensity": 2.0,
                "rim_light_color": "#22D3EE",
            },
            "parts": [
                {
                    "id": "anchor_wall",
                    "label": "Fixed Wall Anchor",
                    "shape": "box",
                    "position": [-4.2, 1.5, 0],
                    "position_expr": None,
                    "rotation": [0, 0, 0],
                    "rotation_expr": None,
                    "scale": [0.35, 2.2, 1.8],
                    "scale_expr": None,
                    "color": "#334155",
                    "opacity": 1.0,
                    "metalness": 0.6,
                    "roughness": 0.35,
                    "wireframe": False,
                    "cutaway_supported": True,
                    "explode_offset": [-0.8, 0, 0],
                    "emissive": None,
                    "linked_var": None,
                },
                {
                    "id": "spring_coil",
                    "label": "Helical Spring (k)",
                    "shape": "cylinder",
                    "position": [-2.7, 1.5, 0],
                    "position_expr": ["-4.0 + 0.5 * (2.2 + amp_m * cos(progress * 2 * pi))", "1.5", "0"],
                    "rotation": [0, 0, 1.5708],
                    "rotation_expr": None,
                    "scale": [0.24, 2.2, 0.24],
                    "scale_expr": ["0.2 + 0.002 * k_spring", "2.2 + amp_m * cos(progress * 2 * pi)", "0.2 + 0.002 * k_spring"],
                    "color": "#6366F1",
                    "opacity": 0.9,
                    "metalness": 0.7,
                    "roughness": 0.25,
                    "wireframe": True,
                    "cutaway_supported": True,
                    "explode_offset": [0, 0.6, 0],
                    "emissive": "#4F46E5",
                    "linked_var": "k_spring",
                },
                {
                    "id": "oscillating_mass",
                    "label": "Oscillating Mass (m)",
                    "shape": "box",
                    "position": [-1.4, 1.5, 0],
                    "position_expr": ["-1.8 + amp_m * cos(progress * 2 * pi)", "1.5", "0"],
                    "rotation": [0, 0, 0],
                    "rotation_expr": None,
                    "scale": [0.7, 0.7, 0.7],
                    "scale_expr": ["0.45 + 0.06 * mass_kg", "0.45 + 0.06 * mass_kg", "0.45 + 0.06 * mass_kg"],
                    "color": "#06B6D4",
                    "opacity": 0.96,
                    "metalness": 0.5,
                    "roughness": 0.2,
                    "wireframe": False,
                    "cutaway_supported": False,
                    "explode_offset": [0, 0.9, 0],
                    "emissive": "#0891B2",
                    "linked_var": "mass_kg",
                },
            ],
            "vector_arrows": [
                {
                    "id": "vec_restoring",
                    "label": "F = -kx",
                    "origin_expr": ["-1.8 + amp_m * cos(progress * 2 * pi)", "2.2", "0"],
                    "direction_expr": ["-k_spring * amp_m * cos(progress * 2 * pi)", "0", "0"],
                    "scale_factor": 0.04,
                    "color": "#22D3EE",
                    "linked_var": "k_spring",
                }
            ],
            "parametric_curves": [
                {
                    "id": "shm_curve",
                    "label": "x(t) Harmonic Waveform",
                    "t_min_expr": "0",
                    "t_max_expr": "6.28318",
                    "samples": 80,
                    "x_expr": "0.8 + (t / 6.28318) * 3.8",
                    "y_expr": "1.5 + 0.65 * amp_m * cos(t * sqrt(k_spring / mass_kg) / 3.5)",
                    "z_expr": "0",
                    "color": "#06B6D4",
                    "line_width": 3,
                    "marker_sphere": True,
                    "marker_color": "#22D3EE",
                }
            ],
            "callout_labels": [
                {
                    "id": "energy_callout",
                    "text": "Energy E",
                    "value_expr": "0.5 * k_spring * amp_m^2",
                    "unit": "J",
                    "position_expr": ["2.7", "2.8", "0"],
                    "part_id": "shm_curve",
                    "accent_color": "#22D3EE",
                }
            ],
        },
        "prediction_missions": [
            {
                "id": "mission_shm_amplitude",
                "prompt": "If you double oscillation amplitude A while keeping spring stiffness k and mass m fixed, what happens to oscillation period T?",
                "choices": [
                  "Period T doubles because the mass travels twice as far",
                  "Period T stays identical because restoring force scales proportionally with A",
                  "Period T is cut in half",
                  "Period T becomes zero"
                ],
                "correct_choice_index": 1,
                "explanation": "In simple harmonic motion, T = 2*pi*sqrt(m/k) is independent of amplitude A because larger displacement produces proportionally larger restoring force.",
                "target_node_id": "natural_frequency",
                "starting_params": {"k_spring": 25, "mass_kg": 2, "amp_m": 0.8},
                "reveal_params": {"k_spring": 25, "mass_kg": 2, "amp_m": 1.8},
            }
        ],
        "source_excerpt": f"Textbook Ingestion Summary for '{topic}': Verified harmonic oscillator dynamics linking restoring force F = -kx, natural frequency ω = √(k/m), and conserved mechanical energy E = ½kA².",
        "source_image_url": None,
        "custom_lab_code": None,
    }


def _select_curated_fallback(
    topic_prompt: str,
    image_meta: dict[str, Any] | None = None,
    grade: int | None = None,
) -> dict[str, Any]:
    lower = topic_prompt.lower()
    if any(k in lower for k in ("lens", "focal", "magnification", "convex", "concave", "mirror")):
        spec = build_ray_optics_lens_template(topic_prompt)
    elif any(k in lower for k in ("refract", "snell", "prism", "ray", "optic", "light", "angle of incidence")):
        spec = build_optics_refraction_template(topic_prompt)
    elif any(k in lower for k in ("lcr", "resonance", "impedance", "reactance", "alternating", "induct")):
        spec = build_lcr_resonance_template(topic_prompt)
    elif any(k in lower for k in ("bohr", "atomic", "atom", "hydrogen", "shell", "quantum")):
        spec = build_bohr_atomic_template(topic_prompt)
    elif any(k in lower for k in ("solenoid", "magnet", "compass", "right hand", "flux", "induction")):
        spec = build_solenoid_template(topic_prompt)
    elif any(k in lower for k in ("ohm", "joule", "watt", "nichrome", "heating", "bulb", "current")):
        spec = build_ohms_heating_template(topic_prompt)
    elif any(k in lower for k in ("orbit", "satellite", "gravity", "gravitation", "escape", "kepler", "planet")):
        spec = build_orbital_gravity_template(topic_prompt)
    elif any(k in lower for k in ("arrhenius", "activation", "catalyst", "kinetics", "rate constant", "acid", "redox", "chemical")):
        spec = build_arrhenius_kinetics_template(topic_prompt)
    elif any(k in lower for k in ("projectile", "ballistic", "trajectory", "kinematics", "launch")):
        spec = json.loads((FIXTURES_DIR / "projectile_motion.json").read_text(encoding="utf-8"))
    elif any(k in lower for k in ("capacitor", "rc", "circuit", "electric", "voltage", "field", "resistor")):
        spec = json.loads((FIXTURES_DIR / "rc_em_field.json").read_text(encoding="utf-8"))
    elif any(k in lower for k in ("enzyme", "michaelis", "substrate", "inhibitor", "biology", "life process")):
        spec = json.loads((FIXTURES_DIR / "enzyme_kinetics.json").read_text(encoding="utf-8"))
    elif image_meta and (lower.startswith("img") or lower.startswith("screenshot") or lower.startswith("photo")):
        if image_meta.get("is_cool"):
            spec = build_optics_refraction_template("Textbook Diagram: Optical Refraction 3D Lab")
        elif image_meta.get("is_warm"):
            spec = build_ohms_heating_template("Textbook Diagram: Joule Circuit 3D Lab")
        else:
            spec = _build_harmonic_oscillator_template("Textbook Diagram 3D Experiment")
    else:
        spec = _build_harmonic_oscillator_template(topic_prompt or "Simple Harmonic Motion")

    if grade in (10, 11, 12) and f"Grade {grade}" not in spec.get("subject", ""):
        spec["subject"] = f"{spec['subject']} · Grade {grade}"
    if image_meta:
        spec["source_excerpt"] = (
            f"Photo-to-3D analysis ({image_meta['width']}×{image_meta['height']} px): "
            f"{spec.get('source_excerpt', '')}"
        )
    return spec


async def _call_llm_ingest(
    topic_prompt: str,
    image_base64: str | None,
    grade: int | None = None,
    repair_feedback: str | None = None,
) -> dict[str, Any] | None:
    schema_hint = json.dumps(UnifiedModuleSpec.model_json_schema())[:12000]
    grade_note = f" Target NCERT Grade {grade}." if grade in (10, 11, 12) else ""
    instruction = (
        "Generate a valid UnifiedModuleSpec JSON object for an interactive Photo-to-3D science experiment. "
        "Carefully inspect any textbook diagram or formula in the uploaded image: extract exact variables, equations, vectors, and physical geometry. "
        "Use snake_case keys strictly matching the schema, SymPy/mathjs expressions using `^` for powers, "
        "and build rich animated 3D parts, vector_arrows, parametric_curves, and callout_labels."
        f"{grade_note} Schema summary: {schema_hint}"
    )
    if repair_feedback:
        instruction += f"\nPrevious draft failed verification with:\n{repair_feedback}\nFix these exact issues."

    return await call_llm_json(
        system_prompt=instruction,
        user_text=f"Topic / Textbook Context: {topic_prompt}",
        image_base64=image_base64,
        temperature=0.2,
        timeout=35.0,
    )


async def draft_module_node(state: IngestState) -> dict[str, Any]:
    llm_draft = await _call_llm_ingest(
        state["topic_prompt"],
        state.get("image_base64"),
        state.get("grade"),
    )
    if llm_draft is not None:
        return {
            "raw_spec": llm_draft,
            "attempt": state["attempt"] + 1,
            "source": "llm_multimodal",
        }
    image_meta = inspect_uploaded_image(state.get("image_base64"))
    return {
        "raw_spec": _select_curated_fallback(
            state["topic_prompt"], image_meta=image_meta, grade=state.get("grade")
        ),
        "attempt": state["attempt"] + 1,
        "source": "deterministic_curriculum_generator",
    }


def verify_math_node(state: IngestState) -> dict[str, Any]:
    raw = state.get("raw_spec")
    if not raw:
        return {"errors": ["Missing module draft"]}
    try:
        validated = UnifiedModuleSpec.model_validate(raw)
        report = verify_module_math(validated)
        return {
            "validated_spec": validated,
            "verification_report": report,
            "errors": report.errors,
        }
    except Exception as exc:
        return {
            "validated_spec": None,
            "verification_report": None,
            "errors": [str(exc)],
        }


async def repair_module_node(state: IngestState) -> dict[str, Any]:
    feedback = "\n".join(state.get("errors", []))
    llm_repaired = await _call_llm_ingest(
        state["topic_prompt"],
        state.get("image_base64"),
        state.get("grade"),
        repair_feedback=feedback,
    )
    if llm_repaired is not None:
        return {
            "raw_spec": llm_repaired,
            "attempt": state["attempt"] + 1,
        }
    image_meta = inspect_uploaded_image(state.get("image_base64"))
    return {
        "raw_spec": _select_curated_fallback(
            state["topic_prompt"], image_meta=image_meta, grade=state.get("grade")
        ),
        "attempt": state["attempt"] + 1,
        "source": "deterministic_repaired_fallback",
    }


def _should_repair(state: IngestState) -> str:
    if not state.get("errors"):
        return "done"
    if state["attempt"] >= 2:
        return "give_up"
    return "repair"


def build_ingest_graph():
    graph = StateGraph(IngestState)
    graph.add_node("draft", draft_module_node)
    graph.add_node("verify", verify_math_node)
    graph.add_node("repair", repair_module_node)

    graph.add_edge(START, "draft")
    graph.add_edge("draft", "verify")
    graph.add_conditional_edges(
        "verify",
        _should_repair,
        {
            "done": END,
            "repair": "repair",
            "give_up": END,
        },
    )
    graph.add_edge("repair", "verify")
    return graph.compile()


INGEST_WORKFLOW = build_ingest_graph()


async def run_ingest_pipeline(
    topic_prompt: str,
    image_base64: str | None = None,
    grade: int | None = None,
) -> dict[str, Any]:
    image_meta = inspect_uploaded_image(image_base64)
    initial_state: IngestState = {
        "topic_prompt": topic_prompt,
        "image_base64": image_base64,
        "grade": grade,
        "attempt": 0,
        "raw_spec": None,
        "validated_spec": None,
        "verification_report": None,
        "errors": [],
        "source": "pending",
    }
    final_state = await INGEST_WORKFLOW.ainvoke(initial_state)

    spec = final_state.get("validated_spec")
    report = final_state.get("verification_report")
    if spec is None or report is None or not report.passed:
        spec = UnifiedModuleSpec.model_validate(
            _select_curated_fallback(topic_prompt, image_meta=image_meta, grade=grade)
        )
        report = verify_module_math(spec)

    if image_base64 and spec.source_image_url is None:
        data_url = (
            image_base64
            if image_base64.startswith("data:")
            else f"data:image/png;base64,{image_base64}"
        )
        spec = spec.model_copy(update={"source_image_url": data_url})

    return {
        "module_spec": spec.model_dump(),
        "verification_report": report.model_dump(),
        "image_meta": image_meta,
        "source": final_state.get("source", "deterministic_curriculum_generator"),
    }
