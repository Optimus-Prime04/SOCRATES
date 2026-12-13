from __future__ import annotations

import base64
from io import BytesIO
import re
from typing import Any

from PIL import Image


def inspect_uploaded_image(image_base64: str | None) -> dict[str, Any] | None:
    """Safely extracts dimensions and visual color profile from an uploaded diagram."""
    if not image_base64:
        return None
    try:
        raw_b64 = image_base64
        if image_base64.startswith("data:"):
            m = re.match(r"^data:[^;]+;base64,(.*)$", image_base64, re.DOTALL)
            if m:
                raw_b64 = m.group(1)
        data = base64.b64decode(raw_b64)
        with Image.open(BytesIO(data)) as img:
            w, h = img.size
            rgb = img.convert("RGB").resize((16, 16))
            pixels = list(rgb.get_flattened_data())
            avg_r = sum(p[0] for p in pixels) / max(1, len(pixels))
            avg_g = sum(p[1] for p in pixels) / max(1, len(pixels))
            avg_b = sum(p[2] for p in pixels) / max(1, len(pixels))
            return {
                "width": w,
                "height": h,
                "aspect": round(w / max(1, h), 2),
                "is_warm": avg_r > avg_b + 12,
                "is_cool": avg_b > avg_r + 10,
            }
    except Exception:
        return None


def build_optics_refraction_template(topic: str) -> dict[str, Any]:
    return {
        "module_id": "custom_refraction_3d",
        "title": topic.strip()[:56] or "Light: Refraction & Snell's Law",
        "subject": "Physics / Optics & Refraction",
        "visual_mode": "3d_diagram",
        "theme_palette": {
            "accent_primary": "#38BDF8",
            "accent_secondary": "#818CF8",
            "emissive_glow": "#22D3EE",
            "scene_bg_tint": "#071422",
            "palette_rationale": "Optical cyan laser paths through translucent glass.",
        },
        "concept_graph": {
            "nodes": [
                {
                    "id": "snell_bending",
                    "label": "Snell's Law & Normal Bending",
                    "summary": "Light slows down when entering a denser optical medium (n2 > 1), bending toward the surface normal via n1*sin(theta1) = n2*sin(theta2).",
                    "status": "untested",
                    "linked_vars": ["theta_deg", "n2"],
                    "linked_3d_part_ids": ["glass_block", "refracted_beam"],
                    "common_misconceptions": [
                        "Thinking light speeds up or bends away from the normal inside glass"
                    ],
                    "evidence_quote": None,
                    "missing_concept": None,
                },
                {
                    "id": "wave_speed_index",
                    "label": "Phase Velocity c / n₂",
                    "summary": "Higher refractive index n2 decreases wavelength and phase speed v = c / n2 inside the medium.",
                    "status": "untested",
                    "linked_vars": ["n2"],
                    "linked_3d_part_ids": ["incident_beam", "speed_callout"],
                    "common_misconceptions": [
                        "Thinking frequency changes instead of wavelength during refraction"
                    ],
                    "evidence_quote": None,
                    "missing_concept": None,
                },
            ],
            "edges": [
                {
                    "id": "e_speed_snell",
                    "source": "wave_speed_index",
                    "target": "snell_bending",
                    "relation": "causes_refraction",
                }
            ],
        },
        "source_equations": [
            {
                "id": "eq_sin_r",
                "label": "Refracted Sine sin(θ₂)",
                "latex": "\\sin\\theta_2 = \\frac{\\sin\\theta_1}{n_2}",
                "expr": "sin(theta_deg * pi / 180) / n2",
                "output_var": "sin_r",
                "output_unit": "ratio",
            },
            {
                "id": "eq_speed",
                "label": "Speed in Medium",
                "latex": "v = \\frac{c}{n_2}",
                "expr": "3.0 / n2",
                "output_var": "v_medium",
                "output_unit": "×10⁸ m/s",
            },
        ],
        "variables": [
            {
                "id": "theta_deg",
                "label": "Angle of Incidence",
                "symbol": "θ₁",
                "unit": "°",
                "min": 10,
                "max": 75,
                "step": 1,
                "default": 40,
            },
            {
                "id": "n2",
                "label": "Refractive Index",
                "symbol": "n₂",
                "unit": "",
                "min": 1.1,
                "max": 2.4,
                "step": 0.05,
                "default": 1.5,
            },
        ],
        "scene_3d_spec": {
            "camera_presets": {
                "isometric": {"position": [3.2, 2.6, 8.2], "target": [0, 0, 0], "fov": 44},
                "side": {"position": [0, 0.2, 8.6], "target": [0, 0, 0], "fov": 42},
                "top": {"position": [0, 8.5, 0.01], "target": [0, 0, 0], "fov": 45},
            },
            "default_camera_preset": "isometric",
            "lighting": {
                "ambient_intensity": 0.7,
                "key_light_position": [5, 8, 6],
                "key_light_intensity": 2.0,
                "rim_light_color": "#38BDF8",
            },
            "parts": [
                {
                    "id": "glass_block",
                    "label": "Optical Slab (n₂)",
                    "shape": "box",
                    "position": [0, -1.65, 0],
                    "position_expr": None,
                    "rotation": [0, 0, 0],
                    "rotation_expr": None,
                    "scale": [7.2, 3.3, 2.6],
                    "scale_expr": None,
                    "color": "#0EA5E9",
                    "opacity": 0.24,
                    "metalness": 0.1,
                    "roughness": 0.15,
                    "wireframe": False,
                    "cutaway_supported": True,
                    "explode_offset": [0, -0.7, 0],
                    "emissive": "#0284C7",
                    "linked_var": "n2",
                },
                {
                    "id": "normal_axis",
                    "label": "Surface Normal",
                    "shape": "cylinder",
                    "position": [0, 0, 0],
                    "position_expr": None,
                    "rotation": [0, 0, 0],
                    "rotation_expr": None,
                    "scale": [0.025, 6.2, 0.025],
                    "scale_expr": None,
                    "color": "#94A3B8",
                    "opacity": 0.65,
                    "metalness": 0.2,
                    "roughness": 0.6,
                    "wireframe": False,
                    "cutaway_supported": False,
                    "explode_offset": [0, 0, 0],
                    "emissive": None,
                    "linked_var": None,
                },
            ],
            "vector_arrows": [
                {
                    "id": "vec_reflected",
                    "label": "Reflected Ray",
                    "origin_expr": ["0", "0", "0"],
                    "direction_expr": ["sin(theta_deg * pi / 180)", "cos(theta_deg * pi / 180)", "0"],
                    "scale_factor": 2.4,
                    "color": "#94A3B8",
                    "linked_var": "theta_deg",
                }
            ],
            "parametric_curves": [
                {
                    "id": "incident_beam",
                    "label": "Incident Laser",
                    "t_min_expr": "0",
                    "t_max_expr": "1",
                    "samples": 40,
                    "x_expr": "-(1 - t) * 3.4 * sin(theta_deg * pi / 180)",
                    "y_expr": "(1 - t) * 3.4 * cos(theta_deg * pi / 180)",
                    "z_expr": "0",
                    "color": "#38BDF8",
                    "line_width": 4,
                    "marker_sphere": True,
                    "marker_color": "#F8FAFC",
                },
                {
                    "id": "refracted_beam",
                    "label": "Refracted Ray",
                    "t_min_expr": "0",
                    "t_max_expr": "1",
                    "samples": 40,
                    "x_expr": "t * 3.4 * (sin(theta_deg * pi / 180) / n2)",
                    "y_expr": "-t * 3.4 * sqrt(1 - (sin(theta_deg * pi / 180) / n2)^2)",
                    "z_expr": "0",
                    "color": "#22D3EE",
                    "line_width": 4,
                    "marker_sphere": True,
                    "marker_color": "#22D3EE",
                },
            ],
            "callout_labels": [
                {
                    "id": "speed_callout",
                    "text": "Speed v",
                    "value_expr": "3.0 / n2",
                    "unit": "×10⁸ m/s",
                    "position_expr": ["2.2", "-2.2", "0"],
                    "part_id": "glass_block",
                    "accent_color": "#22D3EE",
                }
            ],
        },
        "prediction_missions": [
            {
                "id": "mission_refraction_index",
                "prompt": "Raising n2 from 1.3 to 2.4 at fixed θ1 = 50° bends the refracted ray:",
                "choices": [
                    "Closer toward the vertical normal because wave speed drops",
                    "Farther away from the normal",
                    "Straight along the top surface",
                ],
                "correct_choice_index": 0,
                "explanation": "Higher n2 lowers speed c/n2 and shrinks sin(θ2) = sin(θ1)/n2.",
                "target_node_id": "snell_bending",
                "starting_params": {"theta_deg": 50, "n2": 1.3},
                "reveal_params": {"theta_deg": 50, "n2": 2.4},
            }
        ],
        "source_excerpt": f"Extracted 3D Optics Experiment for '{topic or 'Light Refraction'}'.",
        "source_image_url": None,
        "custom_lab_code": None,
    }


def build_ohms_heating_template(topic: str) -> dict[str, Any]:
    return {
        "module_id": "custom_ohms_circuit_3d",
        "title": topic.strip()[:56] or "Electricity: Ohm's Law & Joule Heat",
        "subject": "Physics / Electricity & Circuits",
        "visual_mode": "hybrid",
        "theme_palette": {
            "accent_primary": "#F59E0B",
            "accent_secondary": "#3B82F6",
            "emissive_glow": "#FBBF24",
            "scene_bg_tint": "#0A1022",
            "palette_rationale": "Thermal amber resistor coil and cobalt drift loop.",
        },
        "concept_graph": {
            "nodes": [
                {
                    "id": "ohms_ratio",
                    "label": "Ohm's Law (I = V / R)",
                    "summary": "Circuit current I rises linearly with supply voltage V and inversely with resistance R.",
                    "status": "untested",
                    "linked_vars": ["voltage_v", "resistance_ohm"],
                    "linked_3d_part_ids": ["vec_current", "circuit_loop"],
                    "common_misconceptions": [
                        "Assuming resistance changes automatically to keep current fixed"
                    ],
                    "evidence_quote": None,
                    "missing_concept": None,
                },
                {
                    "id": "joule_heating",
                    "label": "Joule Heating (P = V² / R)",
                    "summary": "Electrical power dissipated as thermal glow scales with the square of voltage across fixed resistance.",
                    "status": "untested",
                    "linked_vars": ["voltage_v", "resistance_ohm"],
                    "linked_3d_part_ids": ["heating_coil", "power_callout"],
                    "common_misconceptions": [
                        "Thinking doubling voltage only doubles thermal power instead of quadrupling it"
                    ],
                    "evidence_quote": None,
                    "missing_concept": None,
                },
            ],
            "edges": [
                {
                    "id": "e_ohm_power",
                    "source": "ohms_ratio",
                    "target": "joule_heating",
                    "relation": "dissipates_power",
                }
            ],
        },
        "source_equations": [
            {
                "id": "eq_current",
                "label": "Current",
                "latex": "I = \\frac{V}{R}",
                "expr": "voltage_v / resistance_ohm",
                "output_var": "current_a",
                "output_unit": "A",
            },
            {
                "id": "eq_power",
                "label": "Power",
                "latex": "P = \\frac{V^2}{R}",
                "expr": "(voltage_v^2) / resistance_ohm",
                "output_var": "power_w",
                "output_unit": "W",
            },
        ],
        "variables": [
            {
                "id": "voltage_v",
                "label": "Voltage",
                "symbol": "V",
                "unit": "V",
                "min": 2,
                "max": 24,
                "step": 1,
                "default": 12,
            },
            {
                "id": "resistance_ohm",
                "label": "Resistance",
                "symbol": "R",
                "unit": "Ω",
                "min": 2,
                "max": 20,
                "step": 1,
                "default": 6,
            },
        ],
        "scene_3d_spec": {
            "camera_presets": {
                "isometric": {"position": [5.4, 4.4, 7.2], "target": [0, 0.8, 0], "fov": 45},
                "side": {"position": [0, 1.4, 8.6], "target": [0, 0.8, 0], "fov": 42},
                "top": {"position": [0, 9.2, 0.01], "target": [0, 0.5, 0], "fov": 45},
            },
            "default_camera_preset": "isometric",
            "lighting": {
                "ambient_intensity": 0.65,
                "key_light_position": [5, 9, 6],
                "key_light_intensity": 2.0,
                "rim_light_color": "#F59E0B",
            },
            "parts": [
                {
                    "id": "battery_cell",
                    "label": "DC Cell",
                    "shape": "cylinder",
                    "position": [-2.6, 0.8, 0],
                    "position_expr": None,
                    "rotation": [0, 0, 0],
                    "rotation_expr": None,
                    "scale": [0.55, 1.4, 0.55],
                    "scale_expr": ["0.55", "0.7 + 0.06 * voltage_v", "0.55"],
                    "color": "#3B82F6",
                    "opacity": 0.96,
                    "metalness": 0.5,
                    "roughness": 0.25,
                    "wireframe": False,
                    "cutaway_supported": True,
                    "explode_offset": [-0.8, 0.4, 0],
                    "emissive": "#2563EB",
                    "linked_var": "voltage_v",
                },
                {
                    "id": "heating_coil",
                    "label": "Nichrome Coil",
                    "shape": "torus",
                    "position": [2.2, 0.8, 0],
                    "position_expr": None,
                    "rotation": [0, 1.5708, 0],
                    "rotation_expr": None,
                    "scale": [0.7, 0.7, 0.7],
                    "scale_expr": [
                        "0.55 + 0.004 * ((voltage_v^2) / resistance_ohm)",
                        "0.55 + 0.004 * ((voltage_v^2) / resistance_ohm)",
                        "0.7",
                    ],
                    "color": "#F59E0B",
                    "opacity": 0.95,
                    "metalness": 0.4,
                    "roughness": 0.2,
                    "wireframe": False,
                    "cutaway_supported": False,
                    "explode_offset": [0.8, 0.5, 0],
                    "emissive": "#F59E0B",
                    "linked_var": "resistance_ohm",
                },
            ],
            "vector_arrows": [
                {
                    "id": "vec_current",
                    "label": "Current I",
                    "origin_expr": ["0", "2.15", "0"],
                    "direction_expr": ["voltage_v / resistance_ohm", "0", "0"],
                    "scale_factor": 0.45,
                    "color": "#60A5FA",
                    "linked_var": "voltage_v",
                }
            ],
            "parametric_curves": [
                {
                    "id": "circuit_loop",
                    "label": "Electron Drift Path",
                    "t_min_expr": "0",
                    "t_max_expr": "6.28318",
                    "samples": 80,
                    "x_expr": "2.4 * cos(t)",
                    "y_expr": "0.8 + 1.2 * sin(t)",
                    "z_expr": "0",
                    "color": "#60A5FA",
                    "line_width": 3,
                    "marker_sphere": True,
                    "marker_color": "#FBBF24",
                }
            ],
            "callout_labels": [
                {
                    "id": "power_callout",
                    "text": "Heat P",
                    "value_expr": "(voltage_v^2) / resistance_ohm",
                    "unit": "W",
                    "position_expr": ["2.2", "2.1", "0"],
                    "part_id": "heating_coil",
                    "accent_color": "#FBBF24",
                }
            ],
        },
        "prediction_missions": [
            {
                "id": "mission_joule_power",
                "prompt": "Doubling voltage V from 6V to 12V across fixed 6 Ω multiplies heating power P = V²/R by:",
                "choices": ["2×", "4×", "0.5×"],
                "correct_choice_index": 1,
                "explanation": "Since P = V²/R, doubling V increases thermal power 4×.",
                "target_node_id": "joule_heating",
                "starting_params": {"voltage_v": 6, "resistance_ohm": 6},
                "reveal_params": {"voltage_v": 12, "resistance_ohm": 6},
            }
        ],
        "source_excerpt": f"Extracted 3D Circuit Experiment for '{topic or 'Ohms Law'}'.",
        "source_image_url": None,
        "custom_lab_code": None,
    }


def build_solenoid_template(topic: str) -> dict[str, Any]:
    return {
        "module_id": "custom_solenoid_3d",
        "title": topic.strip()[:56] or "Magnetic Effects: Solenoid Field",
        "subject": "Physics / Electromagnetism",
        "visual_mode": "3d_diagram",
        "theme_palette": {
            "accent_primary": "#06B6D4",
            "accent_secondary": "#8B5CF6",
            "emissive_glow": "#22D3EE",
            "scene_bg_tint": "#071324",
            "palette_rationale": "Solenoid magnetic flux cyan and copper windings.",
        },
        "concept_graph": {
            "nodes": [
                {
                    "id": "solenoid_field",
                    "label": "Uniform Core Field (B = μ₀ n I)",
                    "summary": "Inside a current-carrying solenoid, parallel magnetic flux density B is uniform and proportional to turn density n and current I.",
                    "status": "untested",
                    "linked_vars": ["current_a", "turns_per_cm"],
                    "linked_3d_part_ids": ["iron_core", "vec_bfield"],
                    "common_misconceptions": [
                        "Assuming magnetic field vanishes inside a hollow coiled solenoid"
                    ],
                    "evidence_quote": None,
                    "missing_concept": None,
                }
            ],
            "edges": [],
        },
        "source_equations": [
            {
                "id": "eq_solenoid_b",
                "label": "Magnetic Field B",
                "latex": "B = \\mu_0 n I",
                "expr": "0.12566 * turns_per_cm * current_a",
                "output_var": "b_mt",
                "output_unit": "mT",
            }
        ],
        "variables": [
            {
                "id": "current_a",
                "label": "Coil Current",
                "symbol": "I",
                "unit": "A",
                "min": 1,
                "max": 12,
                "step": 0.5,
                "default": 5,
            },
            {
                "id": "turns_per_cm",
                "label": "Turn Density",
                "symbol": "n",
                "unit": "turns/cm",
                "min": 5,
                "max": 30,
                "step": 1,
                "default": 15,
            },
        ],
        "scene_3d_spec": {
            "camera_presets": {
                "isometric": {"position": [4.8, 3.8, 7.6], "target": [0, 1.2, 0], "fov": 45},
                "side": {"position": [0, 1.4, 8.2], "target": [0, 1.2, 0], "fov": 42},
                "top": {"position": [0, 9.0, 0.01], "target": [0, 1.2, 0], "fov": 45},
            },
            "default_camera_preset": "isometric",
            "lighting": {
                "ambient_intensity": 0.65,
                "key_light_position": [6, 9, 6],
                "key_light_intensity": 2.0,
                "rim_light_color": "#22D3EE",
            },
            "parts": [
                {
                    "id": "iron_core",
                    "label": "Soft Iron Core",
                    "shape": "cylinder",
                    "position": [0, 1.2, 0],
                    "position_expr": None,
                    "rotation": [0, 0, 1.5708],
                    "rotation_expr": None,
                    "scale": [0.45, 3.8, 0.45],
                    "scale_expr": None,
                    "color": "#64748B",
                    "opacity": 0.68,
                    "metalness": 0.7,
                    "roughness": 0.3,
                    "wireframe": False,
                    "cutaway_supported": True,
                    "explode_offset": [0, -0.7, 0],
                    "emissive": None,
                    "linked_var": None,
                },
                {
                    "id": "coil_center",
                    "label": "Solenoid Windings",
                    "shape": "torus",
                    "position": [0, 1.2, 0],
                    "position_expr": None,
                    "rotation": [0, 1.5708, 0],
                    "rotation_expr": None,
                    "scale": [0.75, 0.75, 0.75],
                    "scale_expr": None,
                    "color": "#F59E0B",
                    "opacity": 0.95,
                    "metalness": 0.8,
                    "roughness": 0.25,
                    "wireframe": False,
                    "cutaway_supported": False,
                    "explode_offset": [0, 0.6, 0],
                    "emissive": "#D97706",
                    "linked_var": "turns_per_cm",
                },
            ],
            "vector_arrows": [
                {
                    "id": "vec_bfield",
                    "label": "Field B",
                    "origin_expr": ["-1.8", "1.2", "0"],
                    "direction_expr": ["0.12566 * turns_per_cm * current_a", "0", "0"],
                    "scale_factor": 0.14,
                    "color": "#22D3EE",
                    "linked_var": "current_a",
                }
            ],
            "parametric_curves": [
                {
                    "id": "flux_loop",
                    "label": "Magnetic Flux Loop",
                    "t_min_expr": "0",
                    "t_max_expr": "6.28318",
                    "samples": 72,
                    "x_expr": "2.8 * cos(t)",
                    "y_expr": "1.2 + (0.9 + 0.02 * current_a) * sin(t)",
                    "z_expr": "0",
                    "color": "#06B6D4",
                    "line_width": 2.5,
                    "marker_sphere": True,
                    "marker_color": "#22D3EE",
                }
            ],
            "callout_labels": [
                {
                    "id": "bfield_callout",
                    "text": "Axis B-Field",
                    "value_expr": "0.12566 * turns_per_cm * current_a",
                    "unit": "mT",
                    "position_expr": ["0", "2.6", "0"],
                    "part_id": "vec_bfield",
                    "accent_color": "#22D3EE",
                }
            ],
        },
        "prediction_missions": [
            {
                "id": "mission_solenoid_turns",
                "prompt": "Doubling turn density n while keeping current I fixed causes solenoid magnetic field B to:",
                "choices": ["Stay same", "Double linearly", "Drop by half"],
                "correct_choice_index": 1,
                "explanation": "B = μ0 n I scales directly with both n and I.",
                "target_node_id": "solenoid_field",
                "starting_params": {"current_a": 5, "turns_per_cm": 10},
                "reveal_params": {"current_a": 5, "turns_per_cm": 20},
            }
        ],
        "source_excerpt": f"Extracted 3D Magnetism Experiment for '{topic or 'Solenoid Field'}'.",
        "source_image_url": None,
        "custom_lab_code": None,
    }


def build_orbital_gravity_template(topic: str) -> dict[str, Any]:
    return {
        "module_id": "custom_orbit_gravity_3d",
        "title": topic.strip()[:56] or "Gravitation: Satellite Orbit & Escape",
        "subject": "Physics / Gravitation",
        "visual_mode": "3d_diagram",
        "theme_palette": {
            "accent_primary": "#06B6D4",
            "accent_secondary": "#6366F1",
            "emissive_glow": "#38BDF8",
            "scene_bg_tint": "#071022",
            "palette_rationale": "Deep orbital sapphire and telemetry cyan.",
        },
        "concept_graph": {
            "nodes": [
                {
                    "id": "orbital_velocity",
                    "label": "Orbital Velocity √(GM/r)",
                    "summary": "Gravity acts centripetally so higher orbits move slower: v0 = sqrt(GM/r).",
                    "status": "untested",
                    "linked_vars": ["orbit_r", "mass_mult"],
                    "linked_3d_part_ids": ["satellite_orbiter", "vec_gravity"],
                    "common_misconceptions": [
                        "Thinking higher altitude satellites must orbit faster"
                    ],
                    "evidence_quote": None,
                    "missing_concept": None,
                }
            ],
            "edges": [],
        },
        "source_equations": [
            {
                "id": "eq_vo",
                "label": "Orbital Speed",
                "latex": "v_o = \\sqrt{\\frac{GM}{r}}",
                "expr": "sqrt(398.6 * mass_mult / orbit_r)",
                "output_var": "v_orb",
                "output_unit": "km/s",
            }
        ],
        "variables": [
            {
                "id": "orbit_r",
                "label": "Orbit Radius",
                "symbol": "r",
                "unit": "×10⁶ m",
                "min": 6.8,
                "max": 24.0,
                "step": 0.4,
                "default": 10.0,
            },
            {
                "id": "mass_mult",
                "label": "Planet Mass",
                "symbol": "M",
                "unit": "M⊕",
                "min": 0.5,
                "max": 3.0,
                "step": 0.25,
                "default": 1.0,
            },
        ],
        "scene_3d_spec": {
            "camera_presets": {
                "isometric": {"position": [5.5, 5.2, 7.2], "target": [0, 1.0, 0], "fov": 46},
                "side": {"position": [0, 1.4, 9.5], "target": [0, 1.0, 0], "fov": 44},
                "top": {"position": [0, 10.5, 0.01], "target": [0, 1.0, 0], "fov": 45},
            },
            "default_camera_preset": "isometric",
            "lighting": {
                "ambient_intensity": 0.65,
                "key_light_position": [6, 10, 6],
                "key_light_intensity": 2.0,
                "rim_light_color": "#38BDF8",
            },
            "parts": [
                {
                    "id": "planet_body",
                    "label": "Central Planet",
                    "shape": "sphere",
                    "position": [0, 1.0, 0],
                    "position_expr": None,
                    "rotation": [0, 0, 0],
                    "rotation_expr": None,
                    "scale": [1.0, 1.0, 1.0],
                    "scale_expr": ["0.75 + 0.25 * mass_mult", "0.75 + 0.25 * mass_mult", "0.75 + 0.25 * mass_mult"],
                    "color": "#2563EB",
                    "opacity": 0.98,
                    "metalness": 0.3,
                    "roughness": 0.35,
                    "wireframe": False,
                    "cutaway_supported": True,
                    "explode_offset": [0, -0.6, 0],
                    "emissive": "#1D4ED8",
                    "linked_var": "mass_mult",
                },
                {
                    "id": "satellite_orbiter",
                    "label": "Satellite",
                    "shape": "box",
                    "position": [2.8, 1.0, 0],
                    "position_expr": ["(1.3 + 0.16 * orbit_r) * cos(progress * 2 * pi)", "1.0", "(1.3 + 0.16 * orbit_r) * sin(progress * 2 * pi)"],
                    "rotation": [0, 0, 0],
                    "rotation_expr": None,
                    "scale": [0.36, 0.28, 0.56],
                    "scale_expr": None,
                    "color": "#E2E8F0",
                    "opacity": 1.0,
                    "metalness": 0.75,
                    "roughness": 0.2,
                    "wireframe": False,
                    "cutaway_supported": False,
                    "explode_offset": [0, 0.8, 0],
                    "emissive": "#06B6D4",
                    "linked_var": "orbit_r",
                },
            ],
            "vector_arrows": [
                {
                    "id": "vec_gravity",
                    "label": "Fg Inward",
                    "origin_expr": ["(1.3 + 0.16 * orbit_r) * cos(progress * 2 * pi)", "1.0", "(1.3 + 0.16 * orbit_r) * sin(progress * 2 * pi)"],
                    "direction_expr": ["-cos(progress * 2 * pi) * (mass_mult * 10 / orbit_r)", "0", "-sin(progress * 2 * pi) * (mass_mult * 10 / orbit_r)"],
                    "scale_factor": 1.4,
                    "color": "#F43F5E",
                    "linked_var": "mass_mult",
                }
            ],
            "parametric_curves": [
                {
                    "id": "orbit_ring",
                    "label": "Circular Orbit",
                    "t_min_expr": "0",
                    "t_max_expr": "6.28318",
                    "samples": 80,
                    "x_expr": "(1.3 + 0.16 * orbit_r) * cos(t)",
                    "y_expr": "1.0",
                    "z_expr": "(1.3 + 0.16 * orbit_r) * sin(t)",
                    "color": "#38BDF8",
                    "line_width": 2.5,
                    "marker_sphere": False,
                    "marker_color": "#22D3EE",
                }
            ],
            "callout_labels": [
                {
                    "id": "speed_callout",
                    "text": "Orbital Speed",
                    "value_expr": "sqrt(398.6 * mass_mult / orbit_r)",
                    "unit": "km/s",
                    "position_expr": ["0", "2.9", "0"],
                    "part_id": "planet_body",
                    "accent_color": "#22D3EE",
                }
            ],
        },
        "prediction_missions": [
            {
                "id": "mission_orbit_r",
                "prompt": "Moving a satellite outward from r = 7.2 to r = 24 changes circular speed vo to:",
                "choices": ["Faster", "Slower (~1/√r)", "Unchanged"],
                "correct_choice_index": 1,
                "explanation": "Gravitational pull weakens outward so circular orbital speed decreases as 1/√r.",
                "target_node_id": "orbital_velocity",
                "starting_params": {"orbit_r": 7.2, "mass_mult": 1.0},
                "reveal_params": {"orbit_r": 24.0, "mass_mult": 1.0},
            }
        ],
        "source_excerpt": f"Extracted 3D Gravitation Experiment for '{topic or 'Satellite Orbit'}'.",
        "source_image_url": None,
        "custom_lab_code": None,
    }


def build_arrhenius_kinetics_template(topic: str) -> dict[str, Any]:
    return {
        "module_id": "custom_kinetics_barrier_3d",
        "title": topic.strip()[:56] or "Chemical Kinetics: Activation Barrier",
        "subject": "Chemistry / Kinetics & Thermodynamics",
        "visual_mode": "hybrid",
        "theme_palette": {
            "accent_primary": "#14B8A6",
            "accent_secondary": "#A855F7",
            "emissive_glow": "#2DD4BF",
            "scene_bg_tint": "#06181A",
            "palette_rationale": "Catalytic teal and transition-state violet.",
        },
        "concept_graph": {
            "nodes": [
                {
                    "id": "arrhenius_barrier",
                    "label": "Activation Energy Ea & Exponential Rate",
                    "summary": "Lowering activation barrier Ea via a catalyst or increasing Kelvin temperature T exponentially boosts rate constant k = A * exp(-Ea / RT).",
                    "status": "untested",
                    "linked_vars": ["temp_k", "ea_kj"],
                    "linked_3d_part_ids": ["energy_barrier", "catalyst_ring"],
                    "common_misconceptions": [
                        "Thinking catalysts shift equilibrium instead of lowering activation barrier Ea"
                    ],
                    "evidence_quote": None,
                    "missing_concept": None,
                }
            ],
            "edges": [],
        },
        "source_equations": [
            {
                "id": "eq_k_rate",
                "label": "Arrhenius Rate k",
                "latex": "k = A \\, e^{-E_a / RT}",
                "expr": "freq_a * exp(-(ea_kj * 1000) / (8.314 * temp_k))",
                "output_var": "k_rate",
                "output_unit": "s⁻¹",
            }
        ],
        "variables": [
            {"id": "temp_k", "label": "Temperature", "symbol": "T", "unit": "K", "min": 260, "max": 520, "step": 10, "default": 320},
            {"id": "ea_kj", "label": "Activation Energy", "symbol": "Ea", "unit": "kJ/mol", "min": 20, "max": 75, "step": 1, "default": 38},
            {"id": "freq_a", "label": "Frequency Factor", "symbol": "A", "unit": "s⁻¹", "min": 100, "max": 800, "step": 25, "default": 400},
        ],
        "scene_3d_spec": {
            "camera_presets": {
                "isometric": {"position": [4.8, 3.9, 7.6], "target": [0, 1.3, 0], "fov": 45},
                "side": {"position": [0, 1.5, 8.2], "target": [0, 1.3, 0], "fov": 42},
                "top": {"position": [0, 9.2, 0.01], "target": [0, 1.3, 0], "fov": 45},
            },
            "default_camera_preset": "isometric",
            "lighting": {
                "ambient_intensity": 0.65,
                "key_light_position": [5, 9, 6],
                "key_light_intensity": 2.0,
                "rim_light_color": "#2DD4BF",
            },
            "parts": [
                {
                    "id": "catalyst_ring",
                    "label": "Transition State Peak",
                    "shape": "torus",
                    "position": [0, 2.2, 0],
                    "position_expr": ["0", "0.9 + 0.032 * ea_kj", "0"],
                    "rotation": [1.5708, 0, 0],
                    "rotation_expr": None,
                    "scale": [0.42, 0.42, 0.42],
                    "scale_expr": None,
                    "color": "#A855F7",
                    "opacity": 0.9,
                    "metalness": 0.4,
                    "roughness": 0.25,
                    "wireframe": False,
                    "cutaway_supported": True,
                    "explode_offset": [0, 0.7, 0],
                    "emissive": "#9333EA",
                    "linked_var": "ea_kj",
                }
            ],
            "vector_arrows": [
                {
                    "id": "vec_rate",
                    "label": "Thermal Energy",
                    "origin_expr": ["-3.0", "1.0", "0"],
                    "direction_expr": ["0", "temp_k / 140", "0"],
                    "scale_factor": 0.75,
                    "color": "#F59E0B",
                    "linked_var": "temp_k",
                }
            ],
            "parametric_curves": [
                {
                    "id": "energy_barrier",
                    "label": "Activation Hill",
                    "t_min_expr": "-3.0",
                    "t_max_expr": "3.0",
                    "samples": 75,
                    "x_expr": "t",
                    "y_expr": "0.7 + (0.035 * ea_kj) * exp(-(t^2) / 1.4)",
                    "z_expr": "0",
                    "color": "#2DD4BF",
                    "line_width": 3.5,
                    "marker_sphere": True,
                    "marker_color": "#FBBF24",
                }
            ],
            "callout_labels": [
                {
                    "id": "rate_callout",
                    "text": "Rate k",
                    "value_expr": "freq_a * exp(-(ea_kj * 1000) / (8.314 * temp_k))",
                    "unit": "s⁻¹",
                    "position_expr": ["0", "3.2", "0"],
                    "part_id": "catalyst_ring",
                    "accent_color": "#2DD4BF",
                }
            ],
        },
        "prediction_missions": [
            {
                "id": "mission_catalyst_kinetics",
                "prompt": "Lowering activation barrier Ea from 50 to 25 kJ/mol causes reaction rate k to:",
                "choices": ["Decrease", "Surge exponentially", "Remain unchanged"],
                "correct_choice_index": 1,
                "explanation": "Lowering Ea increases the fraction e^(-Ea/RT) of energetic collisions exponentially.",
                "target_node_id": "arrhenius_barrier",
                "starting_params": {"temp_k": 350, "ea_kj": 50, "freq_a": 400},
                "reveal_params": {"temp_k": 350, "ea_kj": 25, "freq_a": 400},
            }
        ],
        "source_excerpt": f"Extracted 3D Chemistry Experiment for '{topic or 'Chemical Kinetics'}'.",
        "source_image_url": None,
        "custom_lab_code": None,
    }


def build_lcr_resonance_template(topic: str) -> dict[str, Any]:
    return {
        "module_id": "custom_lcr_resonance_3d",
        "title": topic.strip()[:56] or "Series LCR AC Resonance",
        "subject": "Physics / Alternating Current",
        "visual_mode": "hybrid",
        "theme_palette": {
            "accent_primary": "#F59E0B",
            "accent_secondary": "#3B82F6",
            "emissive_glow": "#FBBF24",
            "scene_bg_tint": "#0A1022",
            "palette_rationale": "Solar amber and cobalt phasor tones for AC resonance.",
        },
        "concept_graph": {
            "nodes": [
                {
                    "id": "reactance_balance",
                    "label": "Reactance Cancellation (XL = XC)",
                    "summary": "Because XL = wL leads current by 90 deg and XC = 1/(wC) lags by 90 deg, equal reactances cancel 180 deg out of phase so impedance drops to Z = R.",
                    "status": "untested",
                    "linked_vars": ["freq_hz", "ind_mh", "cap_uf"],
                    "linked_3d_part_ids": ["vec_reactive", "lcr_curve"],
                    "common_misconceptions": [
                        "Total impedance Z in a series LCR circuit reaches maximum when XL equals XC"
                    ],
                    "evidence_quote": None,
                    "missing_concept": None,
                },
                {
                    "id": "resonance_peak",
                    "label": "Minimum Impedance & Peak Current",
                    "summary": "At resonant frequency f0 = 1/(2*pi*sqrt(L*C)), Z = R reaches minimum and peak AC current reaches I = V0 / R.",
                    "status": "untested",
                    "linked_vars": ["res_ohm", "freq_hz"],
                    "linked_3d_part_ids": ["vec_resistive", "current_callout"],
                    "common_misconceptions": [
                        "Assuming R alters resonant frequency f0 instead of sharpness"
                    ],
                    "evidence_quote": None,
                    "missing_concept": None,
                },
            ],
            "edges": [
                {
                    "id": "e_reactance_peak",
                    "source": "reactance_balance",
                    "target": "resonance_peak",
                    "relation": "maximizes_current",
                }
            ],
        },
        "source_equations": [
            {
                "id": "eq_xl",
                "label": "Inductive Reactance XL",
                "latex": "X_L = 2\\pi f L",
                "expr": "2 * pi * freq_hz * (ind_mh / 1000)",
                "output_var": "xl_ohm",
                "output_unit": "Ω",
            },
            {
                "id": "eq_xc",
                "label": "Capacitive Reactance XC",
                "latex": "X_C = \\frac{1}{2\\pi f C}",
                "expr": "1000000 / (2 * pi * freq_hz * cap_uf)",
                "output_var": "xc_ohm",
                "output_unit": "Ω",
            },
            {
                "id": "eq_ipeak",
                "label": "Peak AC Current",
                "latex": "I = \\frac{V_0}{\\sqrt{R^2 + (X_L - X_C)^2}}",
                "expr": "100 / sqrt(res_ohm^2 + (2 * pi * freq_hz * (ind_mh / 1000) - 1000000 / (2 * pi * freq_hz * cap_uf))^2)",
                "output_var": "i_peak",
                "output_unit": "A",
            },
        ],
        "variables": [
            {"id": "freq_hz", "label": "AC Frequency", "symbol": "f", "unit": "Hz", "min": 80, "max": 260, "step": 2, "default": 160},
            {"id": "ind_mh", "label": "Inductance", "symbol": "L", "unit": "mH", "min": 10, "max": 80, "step": 2, "default": 30},
            {"id": "cap_uf", "label": "Capacitance", "symbol": "C", "unit": "μF", "min": 10, "max": 80, "step": 2, "default": 33},
            {"id": "res_ohm", "label": "Resistance", "symbol": "R", "unit": "Ω", "min": 5, "max": 40, "step": 1, "default": 10},
        ],
        "scene_3d_spec": {
            "camera_presets": {
                "isometric": {"position": [4.6, 3.6, 7.6], "target": [0, 1.2, 0], "fov": 45},
                "side": {"position": [0, 1.4, 8.2], "target": [0, 1.2, 0], "fov": 42},
                "top": {"position": [0, 9.0, 0.01], "target": [0, 1.2, 0], "fov": 45},
            },
            "default_camera_preset": "isometric",
            "lighting": {
                "ambient_intensity": 0.65,
                "key_light_position": [5, 8, 6],
                "key_light_intensity": 2.0,
                "rim_light_color": "#FBBF24",
            },
            "parts": [
                {
                    "id": "inductor_coil",
                    "label": "Solenoid Inductor (L)",
                    "shape": "torus",
                    "position": [-1.8, 1.0, 0],
                    "position_expr": None,
                    "rotation": [0, 0, 0],
                    "rotation_expr": None,
                    "scale": [0.5, 0.5, 0.5],
                    "scale_expr": None,
                    "color": "#F59E0B",
                    "opacity": 0.9,
                    "metalness": 0.6,
                    "roughness": 0.25,
                    "wireframe": False,
                    "cutaway_supported": True,
                    "explode_offset": [-0.8, 0.4, 0],
                    "emissive": "#D97706",
                    "linked_var": "ind_mh",
                },
                {
                    "id": "cap_plate",
                    "label": "AC Capacitor (C)",
                    "shape": "cylinder",
                    "position": [-1.8, 1.0, 1.5],
                    "position_expr": None,
                    "rotation": [0, 0, 0],
                    "rotation_expr": None,
                    "scale": [0.45, 0.35, 0.45],
                    "scale_expr": None,
                    "color": "#3B82F6",
                    "opacity": 0.9,
                    "metalness": 0.5,
                    "roughness": 0.3,
                    "wireframe": False,
                    "cutaway_supported": True,
                    "explode_offset": [0, 0.5, 0.6],
                    "emissive": "#2563EB",
                    "linked_var": "cap_uf",
                },
            ],
            "vector_arrows": [
                {
                    "id": "vec_resistive",
                    "label": "Resistance R",
                    "origin_expr": ["-0.4", "1.0", "0"],
                    "direction_expr": ["res_ohm / 15", "0", "0"],
                    "scale_factor": 0.8,
                    "color": "#F59E0B",
                    "linked_var": "res_ohm",
                },
                {
                    "id": "vec_reactive",
                    "label": "XL - XC Net",
                    "origin_expr": ["-0.4", "1.0", "0"],
                    "direction_expr": ["0", "(2 * pi * freq_hz * (ind_mh / 1000) - 1000000 / (2 * pi * freq_hz * cap_uf)) / 20", "0"],
                    "scale_factor": 0.85,
                    "color": "#A855F7",
                    "linked_var": "freq_hz",
                },
            ],
            "parametric_curves": [
                {
                    "id": "lcr_curve",
                    "label": "Current I(f) Resonance",
                    "t_min_expr": "80",
                    "t_max_expr": "260",
                    "samples": 80,
                    "x_expr": "0.6 + ((t - 80) / 180) * 4.0",
                    "y_expr": "0.5 + 0.32 * (100 / sqrt(res_ohm^2 + (2 * pi * t * (ind_mh / 1000) - 1000000 / (2 * pi * t * cap_uf))^2))",
                    "z_expr": "0",
                    "color": "#FBBF24",
                    "line_width": 3.2,
                    "marker_sphere": True,
                    "marker_color": "#38BDF8",
                }
            ],
            "callout_labels": [
                {
                    "id": "current_callout",
                    "text": "Peak I",
                    "value_expr": "100 / sqrt(res_ohm^2 + (2 * pi * freq_hz * (ind_mh / 1000) - 1000000 / (2 * pi * freq_hz * cap_uf))^2)",
                    "unit": "A",
                    "position_expr": ["2.6", "3.0", "0"],
                    "part_id": "lcr_curve",
                    "accent_color": "#FBBF24",
                }
            ],
        },
        "prediction_missions": [
            {
                "id": "mission_lcr_resonance",
                "prompt": "Sweeping AC frequency f onto resonance (XL = XC) makes series circuit current I:",
                "choices": ["Drop to zero", "Surge to V0/R peak", "Become negative"],
                "correct_choice_index": 1,
                "explanation": "At resonance inductive and capacitive reactances cancel out, leaving minimum impedance Z = R.",
                "target_node_id": "reactance_balance",
                "starting_params": {"freq_hz": 220, "ind_mh": 30, "cap_uf": 33, "res_ohm": 10},
                "reveal_params": {"freq_hz": 160, "ind_mh": 30, "cap_uf": 33, "res_ohm": 10},
            }
        ],
        "source_excerpt": f"Extracted 3D AC Resonance Experiment for '{topic or 'Series LCR Resonance'}'.",
        "source_image_url": None,
        "custom_lab_code": None,
    }


def build_ray_optics_lens_template(topic: str) -> dict[str, Any]:
    return {
        "module_id": "custom_ray_optics_lens_3d",
        "title": topic.strip()[:56] or "Thin Convex Lens Ray Tracing",
        "subject": "Physics / Ray Optics",
        "visual_mode": "3d_diagram",
        "theme_palette": {
            "accent_primary": "#06B6D4",
            "accent_secondary": "#6366F1",
            "emissive_glow": "#22D3EE",
            "scene_bg_tint": "#071324",
            "palette_rationale": "Sharp optical cyan beam traces and converging glass tones.",
        },
        "concept_graph": {
            "nodes": [
                {
                    "id": "lens_formula",
                    "label": "Thin Lens Conjugate Relation",
                    "summary": "By 1/v - 1/u = 1/f, parallel incident rays refract through focus F to form an inverted real image when u > f.",
                    "status": "untested",
                    "linked_vars": ["focal_m", "obj_dist_m"],
                    "linked_3d_part_ids": ["convex_lens", "image_pin"],
                    "common_misconceptions": [
                        "A convex lens always forms an upright image regardless of object distance u"
                    ],
                    "evidence_quote": None,
                    "missing_concept": None,
                }
            ],
            "edges": [],
        },
        "source_equations": [
            {
                "id": "eq_image_dist",
                "label": "Image Distance v",
                "latex": "v = \\frac{f \\cdot |u|}{|u| - f}",
                "expr": "(focal_m * obj_dist_m) / (obj_dist_m - focal_m)",
                "output_var": "v_img",
                "output_unit": "m",
            },
            {
                "id": "eq_magnification",
                "label": "Magnification |m|",
                "latex": "|m| = \\frac{v}{|u|}",
                "expr": "focal_m / (obj_dist_m - focal_m)",
                "output_var": "mag",
                "output_unit": "×",
            },
        ],
        "variables": [
            {"id": "focal_m", "label": "Focal Length", "symbol": "f", "unit": "m", "min": 0.4, "max": 0.8, "step": 0.05, "default": 0.6},
            {"id": "obj_dist_m", "label": "Object Distance", "symbol": "u", "unit": "m", "min": 1.0, "max": 3.0, "step": 0.1, "default": 1.5},
        ],
        "scene_3d_spec": {
            "camera_presets": {
                "isometric": {"position": [2.2, 2.5, 7.6], "target": [0, 1.0, 0], "fov": 45},
                "side": {"position": [0, 1.0, 8.2], "target": [0, 1.0, 0], "fov": 42},
                "top": {"position": [0, 8.5, 0.01], "target": [0, 1.0, 0], "fov": 45},
            },
            "default_camera_preset": "isometric",
            "lighting": {
                "ambient_intensity": 0.7,
                "key_light_position": [4, 8, 6],
                "key_light_intensity": 2.0,
                "rim_light_color": "#22D3EE",
            },
            "parts": [
                {
                    "id": "convex_lens",
                    "label": "Biconvex Crystal Lens",
                    "shape": "sphere",
                    "position": [0, 1.0, 0],
                    "position_expr": None,
                    "rotation": [0, 0, 0],
                    "rotation_expr": None,
                    "scale": [0.35, 1.6, 0.9],
                    "scale_expr": None,
                    "color": "#38BDF8",
                    "opacity": 0.35,
                    "metalness": 0.1,
                    "roughness": 0.1,
                    "wireframe": False,
                    "cutaway_supported": True,
                    "explode_offset": [0, 0.6, 0],
                    "emissive": "#0284C7",
                    "linked_var": "focal_m",
                },
                {
                    "id": "image_pin",
                    "label": "Inverted Real Image",
                    "shape": "cone",
                    "position": [1.5, 0.5, 0],
                    "position_expr": ["(focal_m * obj_dist_m) / (obj_dist_m - focal_m)", "1.0 - 0.5 * (focal_m / (obj_dist_m - focal_m))", "0"],
                    "rotation": [0, 0, 3.14159],
                    "rotation_expr": None,
                    "scale": [0.18, 0.7, 0.18],
                    "scale_expr": ["0.18", "0.7 * (focal_m / (obj_dist_m - focal_m))", "0.18"],
                    "color": "#F43F5E",
                    "opacity": 0.95,
                    "metalness": 0.25,
                    "roughness": 0.3,
                    "wireframe": False,
                    "cutaway_supported": False,
                    "explode_offset": [0.6, 0, 0],
                    "emissive": "#E11D48",
                    "linked_var": "obj_dist_m",
                },
            ],
            "vector_arrows": [
                {
                    "id": "ray_parallel",
                    "label": "Incident Ray",
                    "origin_expr": ["-obj_dist_m", "1.7", "0"],
                    "direction_expr": ["obj_dist_m", "0", "0"],
                    "scale_factor": 1.0,
                    "color": "#38BDF8",
                    "linked_var": "obj_dist_m",
                }
            ],
            "parametric_curves": [
                {
                    "id": "focal_ray_trace",
                    "label": "Converging Focal Ray",
                    "t_min_expr": "0",
                    "t_max_expr": "1",
                    "samples": 40,
                    "x_expr": "t * ((focal_m * obj_dist_m) / (obj_dist_m - focal_m))",
                    "y_expr": "1.7 - t * (0.7 + 0.7 * (focal_m / (obj_dist_m - focal_m)))",
                    "z_expr": "0",
                    "color": "#22D3EE",
                    "line_width": 3.0,
                    "marker_sphere": True,
                    "marker_color": "#F8FAFC",
                }
            ],
            "callout_labels": [
                {
                    "id": "mag_callout",
                    "text": "Image v",
                    "value_expr": "(focal_m * obj_dist_m) / (obj_dist_m - focal_m)",
                    "unit": "m",
                    "position_expr": ["1.5", "2.3", "0"],
                    "part_id": "image_pin",
                    "accent_color": "#38BDF8",
                }
            ],
        },
        "prediction_missions": [
            {
                "id": "mission_lens_2f",
                "prompt": "Moving an object closer toward focal point F outside 2f causes real image distance v to:",
                "choices": ["Shrink toward mirror", "Move farther away & magnify", "Disappear immediately"],
                "correct_choice_index": 1,
                "explanation": "By 1/v = 1/f - 1/|u|, reducing |u| toward f raises image distance v and magnification v/|u|.",
                "target_node_id": "lens_formula",
                "starting_params": {"focal_m": 0.6, "obj_dist_m": 2.4},
                "reveal_params": {"focal_m": 0.6, "obj_dist_m": 1.2},
            }
        ],
        "source_excerpt": f"Extracted 3D Ray Optics Experiment for '{topic or 'Convex Lens'}'.",
        "source_image_url": None,
        "custom_lab_code": None,
    }


def build_bohr_atomic_template(topic: str) -> dict[str, Any]:
    return {
        "module_id": "custom_bohr_atomic_3d",
        "title": topic.strip()[:56] or "Bohr Atomic Shells & Quantized Radius",
        "subject": "Chemistry / Atomic Structure",
        "visual_mode": "3d_diagram",
        "theme_palette": {
            "accent_primary": "#14B8A6",
            "accent_secondary": "#A855F7",
            "emissive_glow": "#2DD4BF",
            "scene_bg_tint": "#06181A",
            "palette_rationale": "Quantum teal electron shells and violet nucleus.",
        },
        "concept_graph": {
            "nodes": [
                {
                    "id": "bohr_radius_quant",
                    "label": "Quantized Radii (r_n ∝ n² / Z)",
                    "summary": "Quantized angular momentum L = n*hbar balanced against Coulomb pull yields radius proportional to n^2/Z and negative bound energy E = -13.6*Z^2/n^2.",
                    "status": "untested",
                    "linked_vars": ["quantum_n", "atomic_z"],
                    "linked_3d_part_ids": ["electron_orbit", "electron_particle"],
                    "common_misconceptions": [
                        "Doubling quantum shell n=1 to n=2 only doubles orbit radius linearly"
                    ],
                    "evidence_quote": None,
                    "missing_concept": None,
                }
            ],
            "edges": [],
        },
        "source_equations": [
            {
                "id": "eq_bohr_r",
                "label": "Quantized Bohr Radius",
                "latex": "r_n = 0.529 \\frac{n^2}{Z}",
                "expr": "0.529 * (quantum_n^2) / atomic_z",
                "output_var": "r_angstrom",
                "output_unit": "Å",
            },
            {
                "id": "eq_bohr_e",
                "label": "Shell Energy En",
                "latex": "E_n = -13.6 \\frac{Z^2}{n^2}",
                "expr": "-13.6 * (atomic_z^2) / (quantum_n^2)",
                "output_var": "energy_ev",
                "output_unit": "eV",
            },
        ],
        "variables": [
            {"id": "quantum_n", "label": "Shell Number", "symbol": "n", "unit": "", "min": 1, "max": 4, "step": 1, "default": 2},
            {"id": "atomic_z", "label": "Atomic Number", "symbol": "Z", "unit": "", "min": 1, "max": 4, "step": 1, "default": 1},
        ],
        "scene_3d_spec": {
            "camera_presets": {
                "isometric": {"position": [3.5, 4.0, 6.2], "target": [0, 1.0, 0], "fov": 45},
                "side": {"position": [0, 1.0, 7.6], "target": [0, 1.0, 0], "fov": 42},
                "top": {"position": [0, 8.2, 0.01], "target": [0, 1.0, 0], "fov": 45},
            },
            "default_camera_preset": "isometric",
            "lighting": {
                "ambient_intensity": 0.65,
                "key_light_position": [4, 8, 6],
                "key_light_intensity": 2.0,
                "rim_light_color": "#2DD4BF",
            },
            "parts": [
                {
                    "id": "nucleus_core",
                    "label": "Atomic Nucleus (+Z)",
                    "shape": "sphere",
                    "position": [0, 1.0, 0],
                    "position_expr": None,
                    "rotation": [0, 0, 0],
                    "rotation_expr": None,
                    "scale": [0.38, 0.38, 0.38],
                    "scale_expr": None,
                    "color": "#A855F7",
                    "opacity": 1.0,
                    "metalness": 0.3,
                    "roughness": 0.25,
                    "wireframe": False,
                    "cutaway_supported": False,
                    "explode_offset": [0, 0.4, 0],
                    "emissive": "#9333EA",
                    "linked_var": "atomic_z",
                },
                {
                    "id": "electron_particle",
                    "label": "Quantized Electron",
                    "shape": "sphere",
                    "position": [2.0, 1.0, 0],
                    "position_expr": ["(0.55 + 0.25 * (quantum_n^2) / atomic_z) * cos(progress * 2 * pi)", "1.0", "(0.55 + 0.25 * (quantum_n^2) / atomic_z) * sin(progress * 2 * pi)"],
                    "rotation": [0, 0, 0],
                    "rotation_expr": None,
                    "scale": [0.22, 0.22, 0.22],
                    "scale_expr": None,
                    "color": "#2DD4BF",
                    "opacity": 1.0,
                    "metalness": 0.2,
                    "roughness": 0.2,
                    "wireframe": False,
                    "cutaway_supported": False,
                    "explode_offset": [0, 0.6, 0],
                    "emissive": "#14B8A6",
                    "linked_var": "quantum_n",
                },
            ],
            "vector_arrows": [
                {
                    "id": "vec_coulomb",
                    "label": "Coulomb Pull",
                    "origin_expr": ["(0.55 + 0.25 * (quantum_n^2) / atomic_z)", "1.0", "0"],
                    "direction_expr": ["-atomic_z / (quantum_n^2)", "0", "0"],
                    "scale_factor": 1.4,
                    "color": "#F59E0B",
                    "linked_var": "atomic_z",
                }
            ],
            "parametric_curves": [
                {
                    "id": "electron_orbit",
                    "label": "Stationary Bohr Shell",
                    "t_min_expr": "0",
                    "t_max_expr": "6.28318",
                    "samples": 72,
                    "x_expr": "(0.55 + 0.25 * (quantum_n^2) / atomic_z) * cos(t)",
                    "y_expr": "1.0",
                    "z_expr": "(0.55 + 0.25 * (quantum_n^2) / atomic_z) * sin(t)",
                    "color": "#14B8A6",
                    "line_width": 2.8,
                    "marker_sphere": False,
                    "marker_color": "#2DD4BF",
                }
            ],
            "callout_labels": [
                {
                    "id": "energy_callout",
                    "text": "Energy En",
                    "value_expr": "-13.6 * (atomic_z^2) / (quantum_n^2)",
                    "unit": "eV",
                    "position_expr": ["0", "2.6", "0"],
                    "part_id": "nucleus_core",
                    "accent_color": "#2DD4BF",
                }
            ],
        },
        "prediction_missions": [
            {
                "id": "mission_bohr_shell3",
                "prompt": "Jumping from ground shell n=1 to n=3 increases hydrogen orbit radius by:",
                "choices": ["3×", "9× (n²)", "1/9×"],
                "correct_choice_index": 1,
                "explanation": "Quantized Bohr radii follow r_n proportional to n², so n=3 expands radius 3² = 9 times.",
                "target_node_id": "bohr_radius_quant",
                "starting_params": {"quantum_n": 1, "atomic_z": 1},
                "reveal_params": {"quantum_n": 3, "atomic_z": 1},
            }
        ],
        "source_excerpt": f"Extracted 3D Atomic Structure Experiment for '{topic or 'Bohr Shell'}'.",
        "source_image_url": None,
        "custom_lab_code": None,
    }
