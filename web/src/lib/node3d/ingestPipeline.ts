import {
  ThemePaletteSchema,
  UnifiedModuleSpecSchema,
  type ThemePalette,
  type UnifiedModuleSpec,
} from "@contracts/moduleSpec";
import { CURRICULUM_MODULES, findCurriculumModuleById } from "@/lib/curriculum";
import { CACHED_DEMO_PRESETS } from "@/lib/presets";
import {
  verifyModuleMathNode,
  type NodeVerificationReport,
} from "./mathVerifier";

export interface NodeIngestResult {
  module_spec: UnifiedModuleSpec;
  verification_report: NodeVerificationReport;
  source: "node_three_ai" | "node_three_synthesizer";
  runtime: "nodejs";
  attempts: number;
}

const NODE_INGEST_SYSTEM_PROMPT = `You are Socrates 3D Lab's Node.js Three.js Scene & Simulation Architect.
Given a science topic or textbook image, output a single valid JSON object matching UnifiedModuleSpec.
Rules:
1. All JSON keys MUST be snake_case.
2. visual_mode MUST be "3d_diagram" or "hybrid".
3. concept_graph MUST have 2 to 5 grounded prerequisite nodes connected as a clean DAG (edge.source -> edge.target) with status="untested".
4. source_equations[].expr MUST be valid mathjs expressions referencing declared variables[].id (allowed: + - * / ^ sin cos tan asin acos atan sqrt exp log abs pi e).
5. scene_3d_spec MUST define rich PBR materials (metalness 0..1, roughness 0..1, opacity 0..1), 3 camera presets ("isometric", "side", "top"), at least 2 multi-part components with realistic proportions resting above y=0, at least 1 math-driven vector arrow, and 1 parametric curve.
6. Emit raw JSON ONLY — no markdown fences.`;

export function buildHarmonicOscillatorSpec(topic: string): UnifiedModuleSpec {
  const cleanTitle = topic.trim() ? `3D Lab: ${topic.trim().slice(0, 56)}` : "3D Lab: Harmonic Oscillator";
  return UnifiedModuleSpecSchema.parse({
    module_id: "custom_harmonic_3d",
    title: cleanTitle,
    subject: "Physics · Oscillations & Waves",
    visual_mode: "hybrid",
    theme_palette: {
      accent_primary: "#06B6D4",
      accent_secondary: "#6366F1",
      emissive_glow: "#22D3EE",
      scene_bg_tint: "#071324",
      palette_rationale:
        "Precision titanium and optical cyan harmonic oscillator apparatus.",
    },
    concept_graph: {
      nodes: [
        {
          id: "restoring_force",
          label: "Hooke's Restoring Force",
          summary:
            "Spring force F = -k*x always opposes displacement x from equilibrium.",
          status: "untested",
          linked_vars: ["k_spring", "amp_m"],
          linked_3d_part_ids: ["spring_coil", "vec_restoring"],
          common_misconceptions: [
            "Thinking restoring force points in the same direction as displacement",
          ],
          evidence_quote: null,
          missing_concept: null,
        },
        {
          id: "natural_frequency",
          label: "Angular Frequency (√(k/m))",
          summary:
            "Natural frequency ω = √(k/m) increases with stiffness k and decreases with mass m, independent of amplitude A.",
          status: "untested",
          linked_vars: ["k_spring", "mass_kg"],
          linked_3d_part_ids: ["oscillating_mass", "shm_curve"],
          common_misconceptions: [
            "Assuming larger amplitude makes a spring oscillator complete cycles faster",
          ],
          evidence_quote: null,
          missing_concept: null,
        },
        {
          id: "energy_exchange",
          label: "Kinetic-Potential Energy Exchange",
          summary:
            "Total mechanical energy E = 0.5*k*A² transfers continuously between elastic spring potential and kinetic energy.",
          status: "untested",
          linked_vars: ["k_spring", "amp_m"],
          linked_3d_part_ids: ["energy_callout", "shm_curve"],
          common_misconceptions: [
            "Thinking total energy drops to zero when passing through equilibrium",
          ],
          evidence_quote: null,
          missing_concept: null,
        },
      ],
      edges: [
        {
          id: "e_hooke_freq",
          source: "restoring_force",
          target: "natural_frequency",
          relation: "sets_omega",
        },
        {
          id: "e_freq_energy",
          source: "natural_frequency",
          target: "energy_exchange",
          relation: "conserves_energy",
        },
      ],
    },
    source_equations: [
      {
        id: "eq_omega",
        label: "Angular Frequency",
        latex: "\\omega = \\sqrt{\\frac{k}{m}}",
        expr: "sqrt(k_spring / mass_kg)",
        output_var: "omega",
        output_unit: "rad/s",
      },
      {
        id: "eq_period",
        label: "Oscillation Period",
        latex: "T = 2\\pi \\sqrt{\\frac{m}{k}}",
        expr: "2 * pi * sqrt(mass_kg / k_spring)",
        output_var: "period_s",
        output_unit: "s",
      },
      {
        id: "eq_energy",
        label: "Total Energy",
        latex: "E = \\frac{1}{2} k A^2",
        expr: "0.5 * k_spring * amp_m^2",
        output_var: "energy_J",
        output_unit: "J",
      },
    ],
    variables: [
      {
        id: "k_spring",
        label: "Spring Stiffness",
        symbol: "k",
        unit: "N/m",
        min: 5,
        max: 80,
        step: 1,
        default: 25,
      },
      {
        id: "mass_kg",
        label: "Mass",
        symbol: "m",
        unit: "kg",
        min: 0.5,
        max: 10,
        step: 0.5,
        default: 2,
      },
      {
        id: "amp_m",
        label: "Amplitude",
        symbol: "A",
        unit: "m",
        min: 0.2,
        max: 2.0,
        step: 0.1,
        default: 1.0,
      },
    ],
    scene_3d_spec: {
      camera_presets: {
        isometric: {
          position: [5.8, 4.2, 8.2],
          target: [0.3, 1.3, 0],
          fov: 45,
        },
        side: {
          position: [0.3, 1.6, 10.0],
          target: [0.3, 1.3, 0],
          fov: 42,
        },
        top: {
          position: [0.3, 10.5, 0.01],
          target: [0.3, 1.0, 0],
          fov: 45,
        },
      },
      default_camera_preset: "isometric",
      lighting: {
        ambient_intensity: 0.65,
        key_light_position: [6, 10, 6],
        key_light_intensity: 2.1,
        rim_light_color: "#22D3EE",
      },
      parts: [
        {
          id: "anchor_wall",
          label: "Machined Anchor Post",
          shape: "box",
          position: [-4.2, 1.4, 0],
          position_expr: null,
          rotation: [0, 0, 0],
          rotation_expr: null,
          scale: [0.38, 2.2, 1.8],
          scale_expr: null,
          color: "#475569",
          opacity: 1.0,
          metalness: 0.78,
          roughness: 0.28,
          wireframe: false,
          cutaway_supported: true,
          explode_offset: [-0.8, 0, 0],
          emissive: null,
          linked_var: null,
        },
        {
          id: "spring_coil",
          label: "Tempered Steel Helical Spring (k)",
          shape: "cylinder",
          position: [-2.7, 1.4, 0],
          position_expr: [
            "-4.01 + 0.5 * (2.21 - 0.5 * (0.52 + 0.055 * mass_kg) + amp_m * cos(progress * 2 * pi))",
            "1.4",
            "0",
          ],
          rotation: [0, 0, 1.5708],
          rotation_expr: null,
          scale: [0.28, 2.2, 0.28],
          scale_expr: [
            "0.24 + 0.002 * k_spring",
            "2.21 - 0.5 * (0.52 + 0.055 * mass_kg) + amp_m * cos(progress * 2 * pi)",
            "0.24 + 0.002 * k_spring",
          ],
          color: "#38BDF8",
          opacity: 0.98,
          metalness: 0.88,
          roughness: 0.2,
          wireframe: false,
          cutaway_supported: false,
          explode_offset: [0, 0.6, 0],
          emissive: "#0284C7",
          linked_var: "k_spring",
        },
        {
          id: "oscillating_mass",
          label: "Calibrated Brass Mass Block (m)",
          shape: "box",
          position: [-1.4, 1.4, 0],
          position_expr: ["-1.8 + amp_m * cos(progress * 2 * pi)", "1.4", "0"],
          rotation: [0, 0, 0],
          rotation_expr: null,
          scale: [0.75, 0.75, 0.75],
          scale_expr: [
            "0.52 + 0.055 * mass_kg",
            "0.52 + 0.055 * mass_kg",
            "0.52 + 0.055 * mass_kg",
          ],
          color: "#D97706",
          opacity: 1.0,
          metalness: 0.86,
          roughness: 0.22,
          wireframe: false,
          cutaway_supported: false,
          explode_offset: [0, 0.9, 0],
          emissive: null,
          linked_var: "mass_kg",
        },
      ],
      vector_arrows: [
        {
          id: "vec_restoring",
          label: "Restoring Force F = -kx",
          origin_expr: ["-1.8 + amp_m * cos(progress * 2 * pi)", "2.25", "0"],
          direction_expr: ["-k_spring * amp_m * cos(progress * 2 * pi)", "0", "0"],
          scale_factor: 0.04,
          color: "#22D3EE",
          linked_var: "k_spring",
        },
      ],
      parametric_curves: [
        {
          id: "dashed_shm_equilibrium",
          label: "Mean Equilibrium Position (x = 0)",
          t_min_expr: "0",
          t_max_expr: "1",
          samples: 20,
          x_expr: "-1.8",
          y_expr: "0.35 + 2.1 * t",
          z_expr: "0",
          color: "#94A3B8",
          line_width: 2,
          marker_sphere: false,
          marker_color: "#94A3B8",
        },
        {
          id: "shm_curve",
          label: "x(t) Harmonic Waveform",
          t_min_expr: "0",
          t_max_expr: "6.28318",
          samples: 90,
          x_expr: "0.8 + (t / 6.28318) * 3.8",
          y_expr: "1.4 + 0.65 * amp_m * cos(t * sqrt(k_spring / mass_kg) / 3.5)",
          z_expr: "0",
          color: "#06B6D4",
          line_width: 3,
          marker_sphere: true,
          marker_color: "#22D3EE",
        },
      ],
      callout_labels: [
        {
          id: "energy_callout",
          text: "Total Energy E",
          value_expr: "0.5 * k_spring * amp_m^2",
          unit: "J",
          position_expr: ["2.7", "2.75", "0"],
          part_id: "shm_curve",
          accent_color: "#22D3EE",
        },
      ],
    },
    prediction_missions: [
      {
        id: "mission_shm_amplitude",
        prompt:
          "If you double oscillation amplitude A while keeping spring stiffness k and mass m fixed, what happens to oscillation period T?",
        choices: [
          "Period T doubles because the mass travels twice as far",
          "Period T stays identical because restoring force scales proportionally with A",
          "Period T is cut in half",
          "Period T becomes zero",
        ],
        correct_choice_index: 1,
        explanation:
          "In simple harmonic motion, T = 2π√(m/k) is independent of amplitude A because larger displacement yields proportionally larger restoring force.",
        target_node_id: "natural_frequency",
        starting_params: { k_spring: 25, mass_kg: 2, amp_m: 0.8 },
        reveal_params: { k_spring: 25, mass_kg: 2, amp_m: 1.8 },
      },
    ],
    source_excerpt: `Node.js Three.js Synthesis for '${topic}': Verified harmonic oscillator dynamics linking F = -kx, natural frequency ω = √(k/m), and conserved energy E = ½kA².`,
    source_image_url: null,
    custom_lab_code: null,
  });
}

function selectCuratedModule(
  topicPrompt: string,
  grade?: number | null,
): UnifiedModuleSpec {
  const lower = topicPrompt.toLowerCase();
  const pickCurriculum = (id: string) =>
    findCurriculumModuleById(id)?.spec ??
    CURRICULUM_MODULES.find((m) => m.spec.module_id === id)?.spec;

  let baseSpec: UnifiedModuleSpec | undefined;

  if (
    ["lens", "focal", "magnification", "convex", "concave", "mirror"].some(
      (k) => lower.includes(k),
    )
  ) {
    baseSpec = pickCurriculum("g12_ray_optics_lens");
  } else if (
    ["refract", "snell", "prism", "ray", "optic", "light", "incidence"].some(
      (k) => lower.includes(k),
    )
  ) {
    baseSpec = pickCurriculum("g10_light_refraction");
  } else if (
    ["lcr", "resonance", "impedance", "reactance", "alternating", "induct"].some(
      (k) => lower.includes(k),
    )
  ) {
    baseSpec = pickCurriculum("g12_ac_lcr_resonance");
  } else if (
    ["bohr", "atomic", "atom", "hydrogen", "shell", "quantum"].some((k) =>
      lower.includes(k),
    )
  ) {
    baseSpec = pickCurriculum("g11_bohr_atomic_model");
  } else if (
    ["solenoid", "magnet", "compass", "right hand", "flux", "induction"].some(
      (k) => lower.includes(k),
    )
  ) {
    baseSpec = pickCurriculum("g10_solenoid_magnetism");
  } else if (
    ["ohm", "joule", "watt", "nichrome", "heating", "bulb", "current"].some(
      (k) => lower.includes(k),
    )
  ) {
    baseSpec = pickCurriculum("g10_ohms_electricity");
  } else if (
    ["orbit", "satellite", "gravity", "gravitation", "escape", "kepler", "planet"].some(
      (k) => lower.includes(k),
    )
  ) {
    baseSpec = pickCurriculum("g11_orbital_gravitation");
  } else if (
    ["arrhenius", "kinetics", "activation", "catalyst", "boltzmann"].some(
      (k) => lower.includes(k),
    )
  ) {
    baseSpec = pickCurriculum("g12_chemical_kinetics");
  } else if (
    ["projectile", "trajectory", "angle", "cannon", "range", "launch"].some(
      (k) => lower.includes(k),
    )
  ) {
    baseSpec = CACHED_DEMO_PRESETS[0];
  } else if (
    ["rc", "capacitor", "dielectric", "charging", "plate", "circuit"].some(
      (k) => lower.includes(k),
    )
  ) {
    baseSpec = CACHED_DEMO_PRESETS[1];
  } else if (
    ["enzyme", "michaelis", "substrate", "inhibitor", "protein", "bio"].some(
      (k) => lower.includes(k),
    )
  ) {
    baseSpec = CACHED_DEMO_PRESETS[2];
  } else if (grade && !topicPrompt.trim()) {
    const gradeMatch = CURRICULUM_MODULES.find((m) => m.grade === grade);
    baseSpec = gradeMatch?.spec;
  }

  if (!baseSpec) {
    return buildHarmonicOscillatorSpec(topicPrompt);
  }

  const cloned = structuredClone(baseSpec);
  if (topicPrompt.trim() && topicPrompt.trim().length < 72) {
    cloned.source_excerpt = `${cloned.source_excerpt ?? ""} (Prompt focus: ${topicPrompt.trim()})`.trim();
  }
  return UnifiedModuleSpecSchema.parse(cloned);
}

function stripJsonFences(raw: string): string {
  const cleaned = raw.trim();
  if (cleaned.startsWith("```")) {
    const firstNewline = cleaned.indexOf("\n");
    const lastFence = cleaned.lastIndexOf("```");
    if (firstNewline !== -1 && lastFence > firstNewline) {
      return cleaned.slice(firstNewline + 1, lastFence).trim();
    }
  }
  return cleaned;
}

async function callNodeMultimodalJson(
  systemPrompt: string,
  userText: string,
  imageBase64?: string | null,
  temperature = 0.25,
): Promise<Record<string, unknown> | null> {
  const geminiKey = (
    process.env.GEMINI_API_KEY ||
    process.env.GOOGLE_API_KEY ||
    ""
  ).trim();
  const openaiKey = (process.env.OPENAI_API_KEY || "").trim();

  if (geminiKey) {
    try {
      const parts: Array<Record<string, unknown>> = [{ text: userText }];
      if (imageBase64 && imageBase64.includes(",")) {
        const [header, data] = imageBase64.split(",", 2);
        const mimeMatch = header.match(/data:([^;]+)/i);
        parts.push({
          inline_data: {
            mime_type: mimeMatch?.[1] ?? "image/png",
            data,
          },
        });
      }
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(geminiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: AbortSignal.timeout(22000),
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents: [{ role: "user", parts }],
            generationConfig: {
              temperature,
              responseMimeType: "application/json",
            },
          }),
        },
      );
      if (res.ok) {
        const body = (await res.json()) as {
          candidates?: Array<{
            content?: { parts?: Array<{ text?: string }> };
          }>;
        };
        const rawText = body.candidates?.[0]?.content?.parts?.[0]?.text;
        if (rawText) {
          return JSON.parse(stripJsonFences(rawText)) as Record<string, unknown>;
        }
      }
    } catch {
      // Fall through to OpenAI or procedural Node Three.js builder
    }
  }

  if (openaiKey) {
    try {
      const userContent: Array<Record<string, unknown>> = [
        { type: "text", text: userText },
      ];
      if (imageBase64) {
        userContent.push({
          type: "image_url",
          image_url: { url: imageBase64 },
        });
      }
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${openaiKey}`,
        },
        signal: AbortSignal.timeout(22000),
        body: JSON.stringify({
          model: process.env.OPENAI_INGEST_MODEL || "gpt-4o-mini",
          temperature,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userContent },
          ],
        }),
      });
      if (res.ok) {
        const body = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const rawText = body.choices?.[0]?.message?.content;
        if (rawText) {
          return JSON.parse(stripJsonFences(rawText)) as Record<string, unknown>;
        }
      }
    } catch {
      // Fall through to procedural Node Three.js builder
    }
  }

  return null;
}

/** Runs multimodal Photo-to-3D or Topic-to-3D generation natively in Node.js + verifies via mathjs. */
export async function runNodeIngestPipeline(params: {
  topic_prompt: string;
  image_base64?: string | null;
  grade?: number | null;
}): Promise<NodeIngestResult> {
  const promptText = params.topic_prompt.trim() || "Simple Harmonic Oscillator";
  const gradeLabel = params.grade ? ` (Grade ${params.grade} NCERT/CBSE level)` : "";
  const llmUserText = `Create a complete, mathematically accurate Three.js 3D lab module for: "${promptText}"${gradeLabel}.`;

  let attempts = 0;
  let candidate = await callNodeMultimodalJson(
    NODE_INGEST_SYSTEM_PROMPT,
    llmUserText,
    params.image_base64,
    0.25,
  );

  while (candidate && attempts < 2) {
    attempts += 1;
    const parsed = UnifiedModuleSpecSchema.safeParse({
      ...candidate,
      source_image_url: params.image_base64 ?? candidate.source_image_url ?? null,
    });
    if (parsed.success) {
      const report = verifyModuleMathNode(parsed.data);
      if (report.passed) {
        return {
          module_spec: parsed.data,
          verification_report: report,
          source: "node_three_ai",
          runtime: "nodejs",
          attempts,
        };
      }
      candidate = await callNodeMultimodalJson(
        NODE_INGEST_SYSTEM_PROMPT,
        `Fix these math/expression errors in the UnifiedModuleSpec JSON: ${report.errors.join("; ")}\nOriginal JSON:\n${JSON.stringify(candidate)}`,
        null,
        0.1,
      );
    } else {
      const issues = parsed.error.issues
        .slice(0, 6)
        .map((i) => `${i.path.join(".")}: ${i.message}`)
        .join("; ");
      candidate = await callNodeMultimodalJson(
        NODE_INGEST_SYSTEM_PROMPT,
        `Fix these schema issues in UnifiedModuleSpec JSON: ${issues}\nOriginal JSON:\n${JSON.stringify(candidate)}`,
        null,
        0.1,
      );
    }
  }

  // Zero-latency high-craft Node.js Three.js fallback synthesizer
  const synthesized = selectCuratedModule(promptText, params.grade);
  const withImage: UnifiedModuleSpec = {
    ...synthesized,
    source_image_url: params.image_base64 ?? synthesized.source_image_url ?? null,
  };
  const report = verifyModuleMathNode(withImage);
  return {
    module_spec: withImage,
    verification_report: report,
    source: "node_three_synthesizer",
    runtime: "nodejs",
    attempts: Math.max(1, attempts),
  };
}

export async function remixThemeNode(params: {
  subject: string;
  title: string;
}): Promise<{ theme_palette: ThemePalette; source: string; runtime: "nodejs" }> {
  const aiPalette = await callNodeMultimodalJson(
    "Return JSON with keys accent_primary, accent_secondary, emissive_glow, scene_bg_tint (6-digit hex colors suited for dark obsidian #0B0C0E UI, scene_bg_tint very dark luminance), palette_rationale.",
    `Create a fresh studio-grade color palette for '${params.title}' (${params.subject}).`,
    null,
    0.75,
  );
  if (aiPalette) {
    const parsed = ThemePaletteSchema.safeParse(aiPalette);
    if (parsed.success) {
      return {
        theme_palette: parsed.data,
        source: "node_ai",
        runtime: "nodejs",
      };
    }
  }

  const lower = `${params.subject} ${params.title}`.toLowerCase();
  if (["bio", "chem", "enzyme", "cell", "mol"].some((k) => lower.includes(k))) {
    return {
      theme_palette: ThemePaletteSchema.parse({
        accent_primary: "#14B8A6",
        accent_secondary: "#A855F7",
        emissive_glow: "#2DD4BF",
        scene_bg_tint: "#06181A",
        palette_rationale:
          "Bio-teal and violet harmonic scheme for molecular interactions.",
      }),
      source: "curated_discipline",
      runtime: "nodejs",
    };
  }
  if (["elect", "circuit", "rc", "lcr", "ohm", "solenoid"].some((k) => lower.includes(k))) {
    return {
      theme_palette: ThemePaletteSchema.parse({
        accent_primary: "#F59E0B",
        accent_secondary: "#3B82F6",
        emissive_glow: "#FBBF24",
        scene_bg_tint: "#0A1022",
        palette_rationale:
          "Warm copper-amber and precision cobalt palette for circuits and fields.",
      }),
      source: "curated_discipline",
      runtime: "nodejs",
    };
  }
  return {
    theme_palette: ThemePaletteSchema.parse({
      accent_primary: "#06B6D4",
      accent_secondary: "#6366F1",
      emissive_glow: "#22D3EE",
      scene_bg_tint: "#071324",
      palette_rationale:
        "Optical cyan and deep indigo palette for physics and aerospace instrumentation.",
    }),
    source: "curated_discipline",
    runtime: "nodejs",
  };
}

export async function repairSandpackCodeNode(params: {
  module_spec: UnifiedModuleSpec;
  code: string;
  error: string;
  stack?: string;
}): Promise<{ repaired_code: string; source: string; runtime: "nodejs" }> {
  const aiFix = await callNodeMultimodalJson(
    "Return JSON { repaired_code: string } fixing the React/Sandpack telemetry lab without breaking LAB_SET_PARAMS postMessage handling.",
    `Error: ${params.error}\nStack: ${params.stack ?? ""}\nModule: ${params.module_spec.title}\nCode:\n${params.code}`,
    null,
    0.15,
  );
  if (
    aiFix &&
    typeof aiFix.repaired_code === "string" &&
    aiFix.repaired_code.trim().length > 20
  ) {
    return {
      repaired_code: aiFix.repaired_code,
      source: "node_ai_repair",
      runtime: "nodejs",
    };
  }

  return {
    repaired_code: params.code,
    source: "node_noop_fallback",
    runtime: "nodejs",
  };
}
