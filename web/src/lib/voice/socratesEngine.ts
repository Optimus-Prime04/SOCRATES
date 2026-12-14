import type { StoreApi } from "zustand";
import type { SocratesToolCall, UnifiedModuleSpec } from "@contracts/moduleSpec";
import { selectNextPriorityNode } from "@/lib/graph/dagLayout";
import { buildSocratesSystemPrompt } from "@/lib/voice/socratesPrompt";
import { dispatchSocratesToolCalls } from "@/lib/voice/toolDispatcher";
import { getBackendUrl } from "@/lib/auth/googleAuth";
import { useStudioStore, type StudioState } from "@/store/useStudioStore";

export interface SocratesTurnResponse {
  reply_text: string;
  tool_calls: SocratesToolCall[];
  source: "backend_llm" | "local_curriculum_engine";
}

export interface StarterChip {
  label: string;
  text: string;
  kind: "misconception" | "teach";
}

export interface DomainCurriculumRule {
  match: (moduleId: string) => boolean;
  chips: StarterChip[];
  nodeId: string;
  partId: string;
  variableId: string;
  misconceptionVal: number;
  fixVal: number;
  misconceptionKeywords: string[];
  fixKeywords: string[];
  misconceptionQuote: string;
  misconceptionMissing: string;
  socratesProbe: string;
  fixQuote: string;
  socratesConfirm: string;
  cameraPreset?: string;
}

const DOMAIN_CURRICULUM_RULES: DomainCurriculumRule[] = [
  {
    match: (id) => id === "g10_light_refraction" || id === "custom_refraction_3d",
    chips: [
      {
        label: "Test denser = faster?",
        text: "Light bends away from the normal when entering glass because photons speed up inside a denser slab.",
        kind: "misconception",
      },
      {
        label: "Explain n = c / v",
        text: "Because optical index n2 = c / v lowers phase velocity in glass, wavefronts compress wavelength and bend toward the surface normal via Snell's Law.",
        kind: "teach",
      },
    ],
    nodeId: "snell_bending",
    partId: "refracted_beam",
    variableId: "n2",
    misconceptionVal: 2.25,
    fixVal: 1.5,
    misconceptionKeywords: ["bends away", "speed up", "speeds up", "faster inside glass"],
    fixKeywords: ["slows down", "toward the normal", "c / v", "c/v", "snell", "denser"],
    misconceptionQuote:
      "Light bends away from the normal inside diamond because optically denser media speed photons up.",
    misconceptionMissing:
      "Denser media lower phase speed v = c / n2, bending the refracted ray toward the normal (n1*sin(theta1) = n2*sin(theta2)).",
    socratesProbe:
      "I pushed refractive index n₂ up to 2.25 — look at how the refracted cyan beam snapped sharply closer to the vertical normal. Why didn't it flare outward?",
    fixQuote:
      "Because higher refractive index n2 lowers light speed v = c/n2 and shrinks wavelength in the crystal, pulling wavefronts toward the normal by Snell's law!",
    socratesConfirm:
      "Spot on — slower phase speed v = c/n₂ bends rays steeply toward the normal while frequency stays unchanged!",
    cameraPreset: "side",
  },
  {
    match: (id) => id === "g10_ohms_electricity" || id === "custom_ohms_circuit_3d",
    chips: [
      {
        label: "Test linear V heating?",
        text: "Doubling voltage V only doubles heating power P because resistance stays constant.",
        kind: "misconception",
      },
      {
        label: "Explain P = V² / R",
        text: "Since Ohm's Law I = V/R doubles current and each charge carries twice the energy V, Joule heating P = I^2*R = V^2/R quadruples power when V doubles.",
        kind: "teach",
      },
    ],
    nodeId: "joule_heating",
    partId: "heating_coil",
    variableId: "voltage_v",
    misconceptionVal: 18,
    fixVal: 12,
    misconceptionKeywords: ["only doubles heating", "linear power", "double voltage doubles heat"],
    fixKeywords: ["quadruple", "v^2", "i^2", "square", "ohm", "4x"],
    misconceptionQuote:
      "Doubling battery voltage across the nichrome coil only doubles thermal heating power.",
    misconceptionMissing:
      "Current I = V/R also doubles, so Joule power P = V^2/R = I^2*R scales with voltage squared (4x heat).",
    socratesProbe:
      "I cranked the voltage source up to 18 V — notice the nichrome coil thermal power badge surged far faster than linear. Why did doubling V multiply heat so sharply?",
    fixQuote:
      "Because Ohm's law I = V/R makes both current and voltage rise, so Joule dissipation P = V*I = V^2/R scales quadratically with V squared!",
    socratesConfirm:
      "Crystal clear — double voltage pushes double current, quadrupling thermal dissipation P = V²/R!",
    cameraPreset: "isometric",
  },
  {
    match: (id) => id === "g10_solenoid_magnetism" || id === "custom_solenoid_3d",
    chips: [
      {
        label: "Test coil ends decay?",
        text: "The solenoid magnetic field drops to zero halfway along the inside axis away from the iron core center.",
        kind: "misconception",
      },
      {
        label: "Explain B = μ₀·n·I",
        text: "Because adjacent current loops reinforce axially, interior field B = mu0 * n * I stays uniform across the axis and scales with turn density n and current I.",
        kind: "teach",
      },
    ],
    nodeId: "uniform_core_field",
    partId: "vec_bfield",
    variableId: "turns_per_cm",
    misconceptionVal: 18,
    fixVal: 10,
    misconceptionKeywords: ["drops to zero", "not uniform", "only near wire", "does not scale"],
    fixKeywords: ["uniform", "turn density", "proportional", "mu0", "loops reinforce", "core"],
    misconceptionQuote:
      "Packing twice as many wire turns per cm does not change B unless battery current increases.",
    misconceptionMissing:
      "Interior solenoid field B = mu0 * n * I scales linearly with both turn density n = N/L and coil current I.",
    socratesProbe:
      "Look at the core flux arrow as I raised turn density n to 18 turns/cm at fixed current. Why did the interior magnetic vector grow proportionally?",
    fixQuote:
      "Because B = mu0*n*I sums circular magnetic loops per unit length n alongside current I, making interior flux lines straight, uniform, and stronger!",
    socratesConfirm:
      "Exact right-hand physics — axial loop superposition makes B = μ₀nI both uniform inside and proportional to turn density!",
    cameraPreset: "isometric",
  },
  {
    match: (id) => id === "g11_orbital_gravitation" || id === "custom_orbit_gravity_3d",
    chips: [
      {
        label: "Test higher orbit = faster?",
        text: "A satellite in a higher orbit radius must travel faster around Earth to stay aloft against gravity.",
        kind: "misconception",
      },
      {
        label: "Explain v₀ = √(GM / r)",
        text: "Equating centripetal force mv^2/r = GMm/r^2 gives orbital speed v = sqrt(GM/r), which decreases with larger radius r while escape speed is sqrt(2) times larger.",
        kind: "teach",
      },
    ],
    nodeId: "centripetal_gravity",
    partId: "vec_tangent",
    variableId: "orbit_r",
    misconceptionVal: 4.5,
    fixVal: 2.5,
    misconceptionKeywords: ["higher orbit", "must travel faster", "pushes outward"],
    fixKeywords: ["decreases", "centripetal", "sqrt", "inversely", "gm/r", "1/sqrt"],
    misconceptionQuote:
      "Moving a satellite to a wider orbit requires a higher orbital speed so it doesn't fall inward.",
    misconceptionMissing:
      "Gravity weakens as 1/r^2, so balancing mv^2/r = GMm/r^2 yields v = sqrt(GM/r), which slows down at larger radius r.",
    socratesProbe:
      "I pushed the satellite out to r = 4.5 R — watch the tangent velocity vector vo shrink. Why does a wider orbit move slower instead of faster?",
    fixQuote:
      "Because gravitational pull weakens as 1/r^2, so less centripetal acceleration mv^2/r is needed and orbital speed v = sqrt(GM/r) decreases with radius!",
    socratesConfirm:
      "Spot on — gravity supplies all centripetal force, so wider orbits require less speed v = √(GM/r)!",
    cameraPreset: "top",
  },
  {
    match: (id) => id === "g11_bohr_atomic_model" || id === "custom_bohr_atomic_3d",
    chips: [
      {
        label: "Test radius ~ n?",
        text: "Doubling Bohr quantum shell n=1 to n=2 only doubles orbit radius proportionally.",
        kind: "misconception",
      },
      {
        label: "Explain r_n ∝ n² / Z",
        text: "Quantized angular momentum L = n*hbar balanced against Coulomb attraction yields radius proportional to n^2/Z and negative bound energy E = -13.6*Z^2/n^2.",
        kind: "teach",
      },
    ],
    nodeId: "bohr_radius_quant",
    partId: "electron_orbit",
    variableId: "quantum_n",
    misconceptionVal: 3,
    fixVal: 2,
    misconceptionKeywords: ["only doubles orbit", "positive energy", "loses energy spiraling"],
    fixKeywords: ["n^2", "squared", "9", "stationary", "angular momentum", "coulomb", "negative"],
    misconceptionQuote:
      "Stepping an electron from shell n=1 to n=3 increases the Bohr orbit radius by 3 times linearly.",
    misconceptionMissing:
      "Because angular momentum L = n*hbar is squared against Coulomb force, Bohr radius scales as r_n proportional to n^2 / Z (9x for n=3!).",
    socratesProbe:
      "I jumped quantum shell n to 3 — check how the stationary orbit ring expanded by 9× relative to n=1! Why n² instead of linear n?",
    fixQuote:
      "Because quantized L = n*hbar squared in mv^2/r balances Coulomb pull Z*e^2/r^2, making orbit radius expand proportional to n^2 / Z!",
    socratesConfirm:
      "Quantum mechanics nailed — discrete L = nℏ forces r_n ∝ n²/Z and discrete negative energy shells!",
    cameraPreset: "isometric",
  },
  {
    match: (id) => id === "g12_ac_lcr_resonance" || id === "custom_lcr_resonance_3d",
    chips: [
      {
        label: "Test Z grows at resonance?",
        text: "Total impedance Z in a series LCR circuit reaches maximum when XL equals XC.",
        kind: "misconception",
      },
      {
        label: "Explain XL = XC cancellation",
        text: "Because inductive XL = wL leads by 90 deg and capacitive XC = 1/(wC) lags by 90 deg, equal reactances cancel 180 deg out of phase so impedance drops to Z = R and current peaks.",
        kind: "teach",
      },
    ],
    nodeId: "reactance_balance",
    partId: "vec_reactive",
    variableId: "freq_hz",
    misconceptionVal: 220,
    fixVal: 159,
    misconceptionKeywords: ["impedance maximum", "infinite z", "add together"],
    fixKeywords: ["cancel", "180", "phase", "minimum", "z = r", "xl = xc", "oppose"],
    misconceptionQuote:
      "At resonance XL + XC adds together to create maximum impedance and stop current.",
    misconceptionMissing:
      "XL and XC are 180° opposite in phase, so (XL - XC)^2 vanishes at resonance, minimizing impedance to Z = R and spiking current!",
    socratesProbe:
      "I swept AC frequency away from resonance to 220 Hz and the purple net reactance arrow grew — drag f back near 159 Hz or explain why XL and XC cancel instead of adding!",
    fixQuote:
      "Because inductor voltage leads current by 90° while capacitor voltage lags by 90°, they subtract as (XL - XC) so equal reactances cancel completely leaving minimum impedance Z = R!",
    socratesConfirm:
      "Exact phasor reasoning — opposing 180° reactances cancel cleanly at resonance f₀, dropping Z to pure R!",
    cameraPreset: "side",
  },
  {
    match: (id) => id === "g12_ray_optics_lens" || id === "custom_ray_optics_lens_3d",
    chips: [
      {
        label: "Test upright real image?",
        text: "A convex lens always forms an enlarged upright real image regardless of object distance u.",
        kind: "misconception",
      },
      {
        label: "Explain m = v / u at 2f",
        text: "By thin lens formula 1/v - 1/u = 1/f, objects outside f converge to inverted real images, and at u = 2f the rays cross at v = 2f with |m| = 1.",
        kind: "teach",
      },
    ],
    nodeId: "lens_formula",
    partId: "image_pin",
    variableId: "obj_dist_m",
    misconceptionVal: 1.4,
    fixVal: 2.0,
    misconceptionKeywords: ["always upright", "always enlarged", "same size everywhere"],
    fixKeywords: ["inverted", "converge", "2f", "1/f", "1/v", "focal", "cross"],
    misconceptionQuote:
      "Placing an object outside focal length 2f produces an upright image behind a convex lens.",
    misconceptionMissing:
      "Converging rays cross below the principal axis outside f, producing a real inverted image whose magnification |m| = v/|u| shrinks beyond 2f.",
    socratesProbe:
      "Look at the converged focal rays behind the glass lens at u = 1.4 m — why did the red image pin invert upside-down beyond the focal point?",
    fixQuote:
      "Because paraxial rays refracting through the convex lens bend toward the focus and cross below the optical axis, forming a real inverted image following 1/v - 1/u = 1/f!",
    socratesConfirm:
      "Sharp ray tracing — real images converge after crossing at F, inverting below the optical axis via 1/v - 1/u = 1/f!",
    cameraPreset: "side",
  },
  {
    match: (id) => id === "g12_chemical_kinetics" || id === "custom_kinetics_barrier_3d",
    chips: [
      {
        label: "Test linear speed with T?",
        text: "Raising temperature speeds molecules slightly linearly without changing the fraction crossing activation barrier Ea.",
        kind: "misconception",
      },
      {
        label: "Explain e^(-Ea/RT)",
        text: "By Arrhenius law k = A * exp(-Ea/(RT)), higher T or a catalyst lowering barrier Ea exponentially multiplies the Maxwell-Boltzmann tail fraction above Ea.",
        kind: "teach",
      },
    ],
    nodeId: "arrhenius_exponential",
    partId: "energy_barrier",
    variableId: "temp_k",
    misconceptionVal: 380,
    fixVal: 300,
    misconceptionKeywords: ["slightly linearly", "without changing fraction", "catalyst changes delta h"],
    fixKeywords: ["exponential", "boltzmann", "barrier", "activation", "ea", "catalyst lowers"],
    misconceptionQuote:
      "Adding a catalyst or raising temperature only increases average molecular collision speed linearly.",
    misconceptionMissing:
      "The Boltzmann factor e^(-Ea/RT) depends exponentially on T and barrier Ea, dramatically surging effective collisions above Ea.",
    socratesProbe:
      "I warmed the reactants to 380 K — watch the emerald rate surge curve jump dramatically instead of creeping up straight! Why is kinetics exponential in T and Ea?",
    fixQuote:
      "Because Arrhenius k = A*e^(-Ea/RT) depends exponentially on temperature T and activation barrier Ea, multiplying the high-energy tail of collisions!",
    socratesConfirm:
      "Chemistry mastery confirmed — exponential Boltzmann tail shifts (or catalytic Ea drops) unlock massive reaction rate gains!",
    cameraPreset: "isometric",
  },
  {
    match: (id) => id === "g11_harmonic_oscillator" || id === "custom_harmonic_3d",
    chips: [
      {
        label: "Test bigger A = faster?",
        text: "Doubling spring oscillation amplitude makes cycles complete faster because total energy rises.",
        kind: "misconception",
      },
      {
        label: "Explain ω = √(k / m)",
        text: "Because Hooke restoring force F = -kx scales linearly with displacement, doubling amplitude boosts acceleration proportionally so period T = 2*pi*sqrt(m/k) remains independent of amplitude.",
        kind: "teach",
      },
    ],
    nodeId: "natural_frequency",
    partId: "oscillating_mass",
    variableId: "amp_m",
    misconceptionVal: 1.8,
    fixVal: 1.0,
    misconceptionKeywords: ["amplitude makes", "cycles faster", "depends on amplitude"],
    fixKeywords: ["independent of amplitude", "hooke", "sqrt(k/m)", "proportional", "m/k"],
    misconceptionQuote:
      "Pulling the spring to twice the amplitude cuts oscillation period T in half.",
    misconceptionMissing:
      "Restoring force F = -kx doubles proportionally with displacement, keeping angular frequency omega = sqrt(k/m) completely independent of amplitude.",
    socratesProbe:
      "I stretched amplitude A to 1.8 m while keeping k and m constant — check the Period T equation card! Why didn't Period T change at all?",
    fixQuote:
      "Because Hooke restoring force F = -k*x grows proportionally with larger stretch A, speeding the mass just enough to keep T = 2*pi*sqrt(m/k) constant!",
    socratesConfirm:
      "Isochronous SHM verified — restoring force proportional to displacement makes period T depend solely on m and k!",
    cameraPreset: "isometric",
  },
];

function findDomainRule(moduleId: string): DomainCurriculumRule | undefined {
  return DOMAIN_CURRICULUM_RULES.find((rule) => rule.match(moduleId));
}

export function getStarterPromptChips(spec: UnifiedModuleSpec): StarterChip[] {
  if (spec.module_id === "projectile_motion_3d") {
    return [
      {
        label: "Test 60° > 30° claim",
        text: "60 degrees goes farther than 30 degrees because it stays in the air longer.",
        kind: "misconception",
      },
      {
        label: "Explain vx & cos(θ)",
        text: "Initial launch velocity splits into independent vx = v0*cos(theta) and vy0 = v0*sin(theta) because horizontal acceleration is zero.",
        kind: "teach",
      },
      {
        label: "Apex speed = 0?",
        text: "At the peak of the arc the projectile velocity is zero at the top.",
        kind: "misconception",
      },
    ];
  }
  if (spec.module_id === "rc_em_field_3d") {
    return [
      {
        label: "Test R cuts Q_max",
        text: "Increasing resistance R reduces final stored charge Q_max because less current flows.",
        kind: "misconception",
      },
      {
        label: "Explain E = V / d",
        text: "Parallel-plate electric field E equals V/d because increasing voltage or shrinking plate separation steepens the potential gradient.",
        kind: "teach",
      },
      {
        label: "Explain tau = R·C",
        text: "Time constant tau = R*C governs exponential charging because opposing plate voltage reduces driving current over time.",
        kind: "teach",
      },
    ];
  }
  if (
    spec.module_id === "enzyme_kinetics_3d" ||
    spec.module_id === "g10_life_processes_enzyme"
  ) {
    return [
      {
        label: "Test [I] lowers Vmax",
        text: "Competitive inhibitor permanently lowers Vmax even if we add excess substrate.",
        kind: "misconception",
      },
      {
        label: "Explain Vmax saturation",
        text: "Reaction velocity plateaus at Vmax because all active sites become saturated at high substrate [S].",
        kind: "teach",
      },
      {
        label: "Explain Km_app shift",
        text: "Competitive inhibition raises apparent Km_app because inhibitor competes reversibly, yet excess [S] outcompetes it to reach Vmax.",
        kind: "teach",
      },
    ];
  }

  const domainRule = findDomainRule(spec.module_id);
  if (domainRule) {
    return domainRule.chips;
  }

  const nextNode = selectNextPriorityNode(spec.concept_graph) ?? spec.concept_graph.nodes[0];
  return [
    {
      label: `Explain ${nextNode.label}`,
      text: `Because ${nextNode.summary}`,
      kind: "teach",
    },
    {
      label: "Test misconception",
      text:
        nextNode.common_misconceptions[0] ??
        "Changing the input parameter always scales the output linearly forever.",
      kind: "misconception",
    },
  ];
}

function maybeUnlockMission(
  spec: UnifiedModuleSpec,
  flippedGreenNodeId: string,
): SocratesToolCall[] {
  const remainingUnfinished = spec.concept_graph.nodes.filter(
    (n) => n.id !== flippedGreenNodeId && n.status !== "green",
  );
  if (remainingUnfinished.length === 0 && spec.prediction_missions.length > 0) {
    const nextMission =
      spec.prediction_missions[spec.prediction_missions.length - 1];
    return [
      {
        tool_name: "unlock_next_mission",
        args: {
          mission_id: nextMission.id,
          summary_feedback:
            "All prerequisite concepts verified — final Prediction Mission unlocked!",
        },
      },
    ];
  }
  return [];
}

/**
 * Deterministic curriculum-grounded evaluator covering all 3 presets plus arbitrary uploaded labs.
 */
export function evaluateLocalSocratesTurn(
  studentText: string,
  spec: UnifiedModuleSpec,
  currentParams: Record<string, number>,
): SocratesTurnResponse {
  const normalized = studentText.toLowerCase();
  const targetNode =
    selectNextPriorityNode(spec.concept_graph) ?? spec.concept_graph.nodes[0];

  // 1) Projectile Motion domain logic
  if (spec.module_id === "projectile_motion_3d") {
    if (
      (normalized.includes("60") &&
        (normalized.includes("farther") ||
          normalized.includes("further") ||
          normalized.includes("longer"))) ||
      normalized.includes("steeper always")
    ) {
      return {
        reply_text:
          "Wait — I just swung the launcher to 60° and pinned the comparison arc. Why does 60° land on the exact same ring as 30° despite staying airborne longer?",
        source: "local_curriculum_engine",
        tool_calls: [
          {
            tool_name: "update_node_mastery",
            args: {
              node_id: "range_symmetry",
              status: "red",
              evidence_quote: studentText,
              missing_concept:
                "Higher launch angle increases flight time T but shrinks horizontal speed vx = v0*cos(theta).",
            },
          },
          {
            tool_name: "set_lab_parameters",
            args: {
              params: { v0: 22, theta_deg: 60 },
              highlight_variable: "theta_deg",
              reason: "Visualizing 60° high arc vs 30° range symmetry",
            },
          },
          {
            tool_name: "focus_3d_element",
            args: {
              part_id: "target_ring",
              camera_preset: "side",
              annotation_text: "Compare 60° landing ring against 30°!",
              explode_factor: null,
            },
          },
        ],
      };
    }

    if (
      (normalized.includes("horizontal") || normalized.includes("vx")) &&
      (normalized.includes("smaller") ||
        normalized.includes("trades") ||
        normalized.includes("trade") ||
        normalized.includes("cos") ||
        normalized.includes("same") ||
        normalized.includes("complementary") ||
        normalized.includes("sin(2"))
    ) {
      const targetId =
        targetNode.id === "velocity_decomposition"
          ? "velocity_decomposition"
          : "range_symmetry";
      return {
        reply_text:
          targetId === "velocity_decomposition"
            ? "Crisp vector decomposition — orthogonal vx = v0·cos(θ) and vy0 = v0·sin(θ) decouple cleanly. Next, why does horizontal velocity stay constant at the apex?"
            : "Spot on — 60° gains hang time T, yet vx = v0·cos(θ) drops proportionally so R = vx·T matches 30°. What remains true about vx at the exact peak?",
        source: "local_curriculum_engine",
        tool_calls: [
          {
            tool_name: "update_node_mastery",
            args: {
              node_id: targetId,
              status: "green",
              evidence_quote: studentText,
              missing_concept: null,
            },
          },
          {
            tool_name: "set_lab_parameters",
            args: {
              params: { theta_deg: 45 },
              highlight_variable: "theta_deg",
              reason: "Returning to 45° optimal symmetry after mastery check",
            },
          },
          {
            tool_name: "focus_3d_element",
            args: {
              part_id: "trajectory_curve",
              camera_preset: "isometric",
              annotation_text: "Optimal 45° Symmetry Verified",
              explode_factor: 0,
            },
          },
          ...maybeUnlockMission(spec, targetId),
        ],
      };
    }

    if (
      normalized.includes("zero at the top") ||
      normalized.includes("stops at the peak") ||
      normalized.includes("velocity is zero")
    ) {
      return {
        reply_text:
          "Look closely at the cyan vx arrow at the apex. Gravity pulls strictly downward, so what horizontal force could slow vx down?",
        source: "local_curriculum_engine",
        tool_calls: [
          {
            tool_name: "update_node_mastery",
            args: {
              node_id: "constant_vx",
              status: "red",
              evidence_quote: studentText,
              missing_concept:
                "Only vertical vy becomes zero at the apex; horizontal vx remains v0*cos(theta).",
            },
          },
          {
            tool_name: "focus_3d_element",
            args: {
              part_id: "vec_vx",
              camera_preset: "side",
              annotation_text: "Watch vx stay constant at apex!",
              explode_factor: null,
            },
          },
        ],
      };
    }
  }

  // 2) RC Circuit & E-Field domain logic
  if (spec.module_id === "rc_em_field_3d") {
    if (
      (normalized.includes("resistor") || normalized.includes("resistance")) &&
      (normalized.includes("reduces final") ||
        normalized.includes("less charge") ||
        normalized.includes("cuts q"))
    ) {
      return {
        reply_text:
          "I just doubled R to 10 kΩ — watch the blue Q(t) curve plateau. Why does it reach the exact same Q_max ceiling later instead of stopping lower?",
        source: "local_curriculum_engine",
        tool_calls: [
          {
            tool_name: "update_node_mastery",
            args: {
              node_id: "rc_time_constant",
              status: "red",
              evidence_quote: studentText,
              missing_concept:
                "Resistance slows charging rate (tau = R*C) but at equilibrium current is zero so Q_max = C*V.",
            },
          },
          {
            tool_name: "set_lab_parameters",
            args: {
              params: { R_kohm: 10 },
              highlight_variable: "R_kohm",
              reason: "Demonstrating R slows charging tau without altering Q_max",
            },
          },
          {
            tool_name: "focus_3d_element",
            args: {
              part_id: "rc_charge_curve",
              camera_preset: "side",
              annotation_text: "Doubled tau — Q_max stays C*V!",
              explode_factor: null,
            },
          },
        ],
      };
    }

    if (
      normalized.includes("v/d") ||
      normalized.includes("gradient") ||
      normalized.includes("separation")
    ) {
      return {
        reply_text:
          "Exact — E = V/d intensifies as the plates squeeze together. Now what happens to charging timescale when you double R?",
        source: "local_curriculum_engine",
        tool_calls: [
          {
            tool_name: "update_node_mastery",
            args: {
              node_id: "plate_efield",
              status: "green",
              evidence_quote: studentText,
              missing_concept: null,
            },
          },
          {
            tool_name: "focus_3d_element",
            args: {
              part_id: "vec_efield_center",
              camera_preset: "isometric",
              annotation_text: "E = V/d verified",
              explode_factor: null,
            },
          },
          ...maybeUnlockMission(spec, "plate_efield"),
        ],
      };
    }
  }

  // 3) Enzyme Kinetics domain logic
  if (
    spec.module_id === "enzyme_kinetics_3d" ||
    spec.module_id === "g10_life_processes_enzyme"
  ) {
    if (
      normalized.includes("inhibitor") &&
      (normalized.includes("lowers vmax") || normalized.includes("permanently"))
    ) {
      return {
        reply_text:
          "I injected [I] = 10 mM inhibitor AND boosted substrate [S] to 36 mM in 3D. Watch the purple curve approach the same Vmax ceiling — why can substrate outcompete [I]?",
        source: "local_curriculum_engine",
        tool_calls: [
          {
            tool_name: "update_node_mastery",
            args: {
              node_id: "competitive_inhibition",
              status: "red",
              evidence_quote: studentText,
              missing_concept:
                "Competitive inhibitor binds reversibly; saturating [S] outcompetes [I], preserving Vmax while raising Km_app.",
            },
          },
          {
            tool_name: "set_lab_parameters",
            args: {
              params: { I_mM: 10, S_mM: 36 },
              highlight_variable: "I_mM",
              reason: "Demonstrating excess [S] outcompeting competitive inhibitor",
            },
          },
          {
            tool_name: "focus_3d_element",
            args: {
              part_id: "inhibitor_ligand",
              camera_preset: "isometric",
              annotation_text: "Reversible competition at active site!",
              explode_factor: 0.25,
            },
          },
        ],
      };
    }
  }

  // 4) All remaining NCERT Grade 10/11/12 & Photo-to-3D domains via table-driven rules
  const matchedRule = findDomainRule(spec.module_id);
  if (matchedRule) {
    const activeNode =
      spec.concept_graph.nodes.find((n) => n.id === matchedRule.nodeId) ?? targetNode;

    if (matchedRule.misconceptionKeywords.some((kw) => normalized.includes(kw))) {
      return {
        reply_text: matchedRule.socratesProbe,
        source: "local_curriculum_engine",
        tool_calls: [
          {
            tool_name: "update_node_mastery",
            args: {
              node_id: activeNode.id,
              status: "red",
              evidence_quote: studentText,
              missing_concept: matchedRule.misconceptionMissing,
            },
          },
          {
            tool_name: "set_lab_parameters",
            args: {
              params: { [matchedRule.variableId]: matchedRule.misconceptionVal },
              highlight_variable: matchedRule.variableId,
              reason: `Inspecting contradiction on ${matchedRule.variableId}`,
            },
          },
          {
            tool_name: "focus_3d_element",
            args: {
              part_id: matchedRule.partId,
              camera_preset: matchedRule.cameraPreset ?? null,
              annotation_text: `Check ${activeNode.label}`,
              explode_factor: null,
            },
          },
        ],
      };
    }

    if (
      matchedRule.fixKeywords.some((kw) => normalized.includes(kw)) &&
      studentText.trim().split(/\s+/).length >= 5
    ) {
      const nextAfter =
        spec.concept_graph.nodes.find(
          (n) => n.id !== activeNode.id && n.status !== "green",
        ) ?? null;

      return {
        reply_text: nextAfter
          ? `${matchedRule.socratesConfirm} Next, how does ${nextAfter.label} connect to ${nextAfter.linked_vars[0] ?? "the simulation"}?`
          : matchedRule.socratesConfirm,
        source: "local_curriculum_engine",
        tool_calls: [
          {
            tool_name: "update_node_mastery",
            args: {
              node_id: activeNode.id,
              status: "green",
              evidence_quote: studentText,
              missing_concept: null,
            },
          },
          {
            tool_name: "set_lab_parameters",
            args: {
              params: { [matchedRule.variableId]: matchedRule.fixVal },
              highlight_variable: matchedRule.variableId,
              reason: "Restoring baseline after causal verification",
            },
          },
          {
            tool_name: "focus_3d_element",
            args: {
              part_id: matchedRule.partId,
              camera_preset: null,
              annotation_text: `${activeNode.label} verified`,
              explode_factor: 0,
            },
          },
          ...maybeUnlockMission(spec, activeNode.id),
        ],
      };
    }
  }

  // 5) General Socratic Rubric (applies cleanly to all remaining nodes & ingested labs)
  const hasCausalKeyword =
    normalized.includes("because") ||
    normalized.includes("proportional") ||
    normalized.includes("inversely") ||
    normalized.includes("increases") ||
    normalized.includes("decreases") ||
    normalized.includes("constant") ||
    normalized.includes("balance") ||
    normalized.includes("trade") ||
    normalized.includes("exponential") ||
    normalized.includes("saturat") ||
    normalized.includes("outcompet") ||
    normalized.includes("equilibrium") ||
    normalized.includes("decouple");

  const mentionsVarOrSummary =
    spec.variables.some(
      (v) =>
        normalized.includes(v.id.toLowerCase()) ||
        normalized.includes(v.label.toLowerCase()),
    ) ||
    targetNode.linked_vars.some((lv) => normalized.includes(lv.toLowerCase()));

  const matchesKnownMisconception = targetNode.common_misconceptions.some(
    (m) => {
      const mNorm = m.trim().toLowerCase();
      return (
        mNorm === normalized ||
        (mNorm.length >= 16 && normalized.includes(mNorm.slice(0, 24)))
      );
    },
  );

  const hasExplicitMisconception =
    matchesKnownMisconception ||
    normalized.includes("always") ||
    normalized.includes("never changes") ||
    normalized.includes("stops completely") ||
    normalized.includes("infinite") ||
    normalized.includes("forever") ||
    normalized.includes("drops to zero") ||
    normalized.includes("speeds up inside");

  if (hasExplicitMisconception) {
    const varId = targetNode.linked_vars[0] ?? spec.variables[0].id;
    const variable = spec.variables.find((v) => v.id === varId) ?? spec.variables[0];
    const nudgeVal =
      (currentParams[variable.id] ?? variable.default) <
      (variable.min + variable.max) / 2
        ? Number((variable.min + (variable.max - variable.min) * 0.78).toFixed(2))
        : Number((variable.min + (variable.max - variable.min) * 0.25).toFixed(2));
    const partId = targetNode.linked_3d_part_ids[0] ?? null;

    return {
      reply_text: `Hold on — test that claim against the 3D model I just adjusted for ${variable.label}. What actually changed in the diagram, and why does your rule break there?`,
      source: "local_curriculum_engine",
      tool_calls: [
        {
          tool_name: "update_node_mastery",
          args: {
            node_id: targetNode.id,
            status: "red",
            evidence_quote: studentText,
            missing_concept: targetNode.summary,
          },
        },
        {
          tool_name: "set_lab_parameters",
          args: {
            params: { [variable.id]: nudgeVal },
            highlight_variable: variable.id,
            reason: `Stress-testing student assumption on ${variable.label}`,
          },
        },
        {
          tool_name: "focus_3d_element",
          args: {
            part_id: partId,
            camera_preset: null,
            annotation_text: `Contradiction Check: ${targetNode.label}`,
            explode_factor: null,
          },
        },
      ],
    };
  }

  if (hasCausalKeyword && studentText.trim().split(/\s+/).length >= 6) {
    const nextAfter =
      spec.concept_graph.nodes.find(
        (n) => n.id !== targetNode.id && n.status !== "green",
      ) ?? null;

    return {
      reply_text: nextAfter
        ? `Clear causal reasoning on ${targetNode.label}. Now connect that to "${nextAfter.label}" — how does ${nextAfter.linked_vars[0] ?? "the next variable"} govern what happens next?`
        : `You nailed the causal mechanism behind ${targetNode.label} — your entire Concept Graph is verified green!`,
      source: "local_curriculum_engine",
      tool_calls: [
        {
          tool_name: "update_node_mastery",
          args: {
            node_id: targetNode.id,
            status: "green",
            evidence_quote: studentText,
            missing_concept: null,
          },
        },
        ...(targetNode.linked_3d_part_ids[0]
          ? [
              {
                tool_name: "focus_3d_element" as const,
                args: {
                  part_id: targetNode.linked_3d_part_ids[0],
                  camera_preset: null,
                  annotation_text: `${targetNode.label} verified`,
                  explode_factor: null,
                },
              },
            ]
          : []),
        ...maybeUnlockMission(spec, targetNode.id),
      ],
    };
  }

  if (mentionsVarOrSummary || studentText.trim().split(/\s+/).length >= 4) {
    return {
      reply_text: `You identified ${targetNode.label}, which is a solid start — now give me the mechanism. Specifically, why does changing ${targetNode.linked_vars[0] ?? "that parameter"} alter the outcome?`,
      source: "local_curriculum_engine",
      tool_calls: [
        {
          tool_name: "update_node_mastery",
          args: {
            node_id: targetNode.id,
            status: "amber",
            evidence_quote: studentText,
            missing_concept: `Needs causal explanation: ${targetNode.summary}`,
          },
        },
      ],
    };
  }

  return {
    reply_text: `Let's anchor on "${targetNode.label}". Looking at the 3D diagram, what physical factor determines it?`,
    source: "local_curriculum_engine",
    tool_calls: [],
  };
}

export async function runSocratesTurn(
  studentText: string,
  storeApi: StoreApi<StudioState> = useStudioStore,
): Promise<SocratesTurnResponse> {
  const state = storeApi.getState();
  const trimmed = studentText.trim();
  if (!trimmed) {
    return {
      reply_text: "I didn't catch that — give me your explanation in one sentence.",
      tool_calls: [],
      source: "local_curriculum_engine",
    };
  }

  state.appendTranscript({ speaker: "student", text: trimmed });
  state.setVoiceStatus("thinking");

  let result: SocratesTurnResponse;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(`${getBackendUrl()}/api/socrates/turn`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        student_text: trimmed,
        system_prompt: buildSocratesSystemPrompt(
          state.module_spec,
          state.lab_params,
        ),
        module_spec: state.module_spec,
        lab_params: state.lab_params,
      }),
    });
    clearTimeout(timer);

    if (res.ok) {
      const json = (await res.json()) as {
        source?: string;
        reply_text?: string | null;
        tool_calls?: SocratesToolCall[];
      };
      if (json.source !== "local_fallback" && json.reply_text) {
        result = {
          reply_text: json.reply_text,
          tool_calls: Array.isArray(json.tool_calls) ? json.tool_calls : [],
          source: "backend_llm",
        };
      } else {
        result = evaluateLocalSocratesTurn(
          trimmed,
          state.module_spec,
          state.lab_params,
        );
      }
    } else {
      result = evaluateLocalSocratesTurn(
        trimmed,
        state.module_spec,
        state.lab_params,
      );
    }
  } catch {
    result = evaluateLocalSocratesTurn(
      trimmed,
      state.module_spec,
      state.lab_params,
    );
  }

  const dispatchResults = dispatchSocratesToolCalls(result.tool_calls, storeApi);
  const badges = dispatchResults
    .filter((r) => r.ok)
    .map((r) => `${r.tool_name}: ${r.summary}`);

  storeApi.getState().appendTranscript({
    speaker: "socrates",
    text: result.reply_text,
    tool_badges: badges.length > 0 ? badges : undefined,
  });
  storeApi.getState().setVoiceStatus("idle");

  return result;
}

/**
 * Venue Fail-Safe Replay scripts tailored per preset for noisy hackathon judging halls.
 */
export function getDemoMisconceptionScript(spec: UnifiedModuleSpec): {
  misconceptionQuote: string;
  misconceptionCalls: SocratesToolCall[];
  socratesProbe: string;
  fixQuote: string;
  fixCalls: SocratesToolCall[];
  socratesConfirm: string;
} {
  if (spec.module_id === "projectile_motion_3d") {
    return {
      misconceptionQuote:
        "60 degrees goes farther than 30 degrees because it stays in the air longer.",
      misconceptionCalls: [
        {
          tool_name: "update_node_mastery",
          args: {
            node_id: "range_symmetry",
            status: "red",
            evidence_quote:
              "60 degrees goes farther than 30 degrees because it stays in the air longer.",
            missing_concept:
              "Ignored that higher launch angle shrinks horizontal speed vx = v0*cos(theta).",
          },
        },
        {
          tool_name: "set_lab_parameters",
          args: {
            params: { v0: 22, theta_deg: 60 },
            highlight_variable: "theta_deg",
            reason: "Demo replay: showing 60° lands at the same range as 30°",
          },
        },
        {
          tool_name: "focus_3d_element",
          args: {
            part_id: "target_ring",
            camera_preset: "side",
            annotation_text: "Notice R(60°) == R(30°)!",
            explode_factor: 0,
          },
        },
      ],
      socratesProbe:
        "Look at the landing ring at 60° — it hits the exact same spot as 30°! Why didn't extra hang time give it more horizontal distance?",
      fixQuote:
        "Because 60 degrees increases flight time T, but horizontal speed vx = v0*cos(theta) gets smaller in exact proportion, so R = vx * T stays identical!",
      fixCalls: [
        {
          tool_name: "update_node_mastery",
          args: {
            node_id: "range_symmetry",
            status: "green",
            evidence_quote:
              "60 degrees increases flight time T, but vx = v0*cos(theta) shrinks proportionally so R = vx*T stays identical.",
            missing_concept: null,
          },
        },
        {
          tool_name: "set_lab_parameters",
          args: {
            params: { v0: 22, theta_deg: 45 },
            highlight_variable: "theta_deg",
            reason: "Returning to 45° optimal symmetry after mastery check",
          },
        },
        {
          tool_name: "focus_3d_element",
          args: {
            part_id: "trajectory_curve",
            camera_preset: "isometric",
            annotation_text: "Mastery Verified: Complementary Range Symmetry",
            explode_factor: 0,
          },
        },
      ],
      socratesConfirm:
        "Exactly right — vx·T balances at complementary angles and peaks at 45°. Concept node mastered!",
    };
  }

  if (spec.module_id === "rc_em_field_3d") {
    return {
      misconceptionQuote:
        "Doubling series resistance R cuts final capacitor charge Q_max in half because less current gets through.",
      misconceptionCalls: [
        {
          tool_name: "update_node_mastery",
          args: {
            node_id: "rc_time_constant",
            status: "red",
            evidence_quote:
              "Doubling series resistance R cuts final capacitor charge Q_max in half.",
            missing_concept:
              "R only slows charging rate (tau = R*C); at equilibrium Q_max = C*V is unchanged.",
          },
        },
        {
          tool_name: "set_lab_parameters",
          args: {
            params: { R_kohm: 12, C_uF: 100, V_src: 12 },
            highlight_variable: "R_kohm",
            reason: "Demo replay: doubling R stretches tau = R*C without lowering Q_max",
          },
        },
        {
          tool_name: "focus_3d_element",
          args: {
            part_id: "rc_charge_curve",
            camera_preset: "side",
            annotation_text: "Watch Q(t) still approach C*V!",
            explode_factor: 0,
          },
        },
      ],
      socratesProbe:
        "I boosted R to 12 kΩ — notice the Q(t) curve rises more gently, yet still climbs toward the exact same plateau. Why doesn't R reduce Q_max?",
      fixQuote:
        "Because resistance limits charging current rate and doubles tau = R*C, while at equilibrium current stops so final charge Q_max = C*V depends only on C and V!",
      fixCalls: [
        {
          tool_name: "update_node_mastery",
          args: {
            node_id: "rc_time_constant",
            status: "green",
            evidence_quote:
              "Resistance doubles tau = R*C, but at equilibrium Q_max = C*V is independent of R.",
            missing_concept: null,
          },
        },
        {
          tool_name: "set_lab_parameters",
          args: {
            params: { R_kohm: 5, C_uF: 100, V_src: 12 },
            highlight_variable: "R_kohm",
            reason: "Restoring nominal RC time constant after mastery check",
          },
        },
        {
          tool_name: "focus_3d_element",
          args: {
            part_id: "dielectric_core",
            camera_preset: "isometric",
            annotation_text: "Mastery Verified: RC Time Constant",
            explode_factor: 0,
          },
        },
      ],
      socratesConfirm:
        "Nailed it — R sets the clock speed τ = RC, while C·V sets the final charge bucket!",
    };
  }

  if (
    spec.module_id === "enzyme_kinetics_3d" ||
    spec.module_id === "g10_life_processes_enzyme"
  ) {
    return {
      misconceptionQuote:
        "Adding a competitive inhibitor permanently lowers Vmax no matter how much substrate [S] is present.",
      misconceptionCalls: [
        {
          tool_name: "update_node_mastery",
          args: {
            node_id: "competitive_inhibition",
            status: "red",
            evidence_quote:
              "Competitive inhibitor permanently lowers Vmax regardless of substrate [S].",
            missing_concept:
              "Saturating [S] outcompetes reversible competitive inhibitor, preserving Vmax while raising Km_app.",
          },
        },
        {
          tool_name: "set_lab_parameters",
          args: {
            params: { I_mM: 10, S_mM: 36, Vmax: 60 },
            highlight_variable: "I_mM",
            reason: "Demo replay: excess [S] outcompetes [I] at the active site",
          },
        },
        {
          tool_name: "focus_3d_element",
          args: {
            part_id: "inhibitor_ligand",
            camera_preset: "isometric",
            annotation_text: "Excess [S] outcompetes [I]!",
            explode_factor: 0.25,
          },
        },
      ],
      socratesProbe:
        "I added [I] = 10 mM and flooded the pocket with [S] = 36 mM. Look at the kinetic curve climbing back toward Vmax — why didn't Vmax drop permanently?",
      fixQuote:
        "Because competitive inhibitors bind reversibly to the same active site, raising apparent Km_app, so high substrate [S] outcompetes [I] and still achieves Vmax!",
      fixCalls: [
        {
          tool_name: "update_node_mastery",
          args: {
            node_id: "competitive_inhibition",
            status: "green",
            evidence_quote:
              "Reversible competition increases Km_app while saturating [S] still recovers Vmax.",
            missing_concept: null,
          },
        },
        {
          tool_name: "set_lab_parameters",
          args: {
            params: { I_mM: 0, S_mM: 8 },
            highlight_variable: "S_mM",
            reason: "Restoring uninhibited baseline after mastery verification",
          },
        },
        {
          tool_name: "focus_3d_element",
          args: {
            part_id: "active_site_pocket",
            camera_preset: "isometric",
            annotation_text: "Mastery Verified: Competitive Inhibition",
            explode_factor: 0,
          },
        },
      ],
      socratesConfirm:
        "Spot on — reversible active-site competition raises Km_app without reducing Vmax!",
    };
  }

  const matchedRule = findDomainRule(spec.module_id);
  if (matchedRule) {
    const resolvedNodeId =
      spec.concept_graph.nodes.find((n) => n.id === matchedRule.nodeId)?.id ??
      spec.concept_graph.nodes[0]?.id ??
      matchedRule.nodeId;
    return {
      misconceptionQuote: matchedRule.misconceptionQuote,
      misconceptionCalls: [
        {
          tool_name: "update_node_mastery",
          args: {
            node_id: resolvedNodeId,
            status: "red",
            evidence_quote: matchedRule.misconceptionQuote,
            missing_concept: matchedRule.misconceptionMissing,
          },
        },
        {
          tool_name: "set_lab_parameters",
          args: {
            params: { [matchedRule.variableId]: matchedRule.misconceptionVal },
            highlight_variable: matchedRule.variableId,
            reason: `Demo replay: testing ${resolvedNodeId}`,
          },
        },
        {
          tool_name: "focus_3d_element",
          args: {
            part_id: matchedRule.partId,
            camera_preset: matchedRule.cameraPreset ?? spec.scene_3d_spec.default_camera_preset,
            annotation_text: `Contradiction: ${matchedRule.variableId}`,
            explode_factor: 0.25,
          },
        },
      ],
      socratesProbe: matchedRule.socratesProbe,
      fixQuote: matchedRule.fixQuote,
      fixCalls: [
        {
          tool_name: "update_node_mastery",
          args: {
            node_id: resolvedNodeId,
            status: "green",
            evidence_quote: matchedRule.fixQuote,
            missing_concept: null,
          },
        },
        {
          tool_name: "set_lab_parameters",
          args: {
            params: { [matchedRule.variableId]: matchedRule.fixVal },
            highlight_variable: matchedRule.variableId,
            reason: "Restoring nominal operating point after mastery check",
          },
        },
        {
          tool_name: "focus_3d_element",
          args: {
            part_id: matchedRule.partId,
            camera_preset: spec.scene_3d_spec.default_camera_preset,
            annotation_text: "Mastery Verified",
            explode_factor: 0,
          },
        },
      ],
      socratesConfirm: matchedRule.socratesConfirm,
    };
  }

  const targetNode =
    selectNextPriorityNode(spec.concept_graph) ?? spec.concept_graph.nodes[0];
  const firstVar =
    spec.variables.find((v) => v.id === targetNode.linked_vars[0]) ??
    spec.variables[0];
  const highVal = Number(
    (firstVar.min + (firstVar.max - firstVar.min) * 0.85).toFixed(2),
  );
  const firstPart = targetNode.linked_3d_part_ids[0] ?? null;

  return {
    misconceptionQuote:
      targetNode.common_misconceptions[0] ??
      `Increasing ${firstVar.label} always scales the output linearly forever.`,
    misconceptionCalls: [
      {
        tool_name: "update_node_mastery",
        args: {
          node_id: targetNode.id,
          status: "red",
          evidence_quote:
            targetNode.common_misconceptions[0] ??
            `Assumed ${firstVar.label} scales without tradeoff.`,
          missing_concept: targetNode.summary,
        },
      },
      {
        tool_name: "set_lab_parameters",
        args: {
          params: { [firstVar.id]: highVal },
          highlight_variable: firstVar.id,
          reason: `Demo replay: testing misconception on ${firstVar.label}`,
        },
      },
      {
        tool_name: "focus_3d_element",
        args: {
          part_id: firstPart,
          camera_preset: spec.scene_3d_spec.default_camera_preset,
          annotation_text: `Contradiction Check: ${targetNode.label}`,
          explode_factor: 0.25,
        },
      },
    ],
    socratesProbe: `Look at what happened when I pushed ${firstVar.label} to ${highVal} ${firstVar.unit}. Why does the 3D system contradict that assumption?`,
    fixQuote: `Because ${targetNode.summary}`,
    fixCalls: [
      {
        tool_name: "update_node_mastery",
        args: {
          node_id: targetNode.id,
          status: "green",
          evidence_quote: targetNode.summary,
          missing_concept: null,
        },
      },
      {
        tool_name: "set_lab_parameters",
        args: {
          params: { [firstVar.id]: firstVar.default },
          highlight_variable: firstVar.id,
          reason: "Restoring nominal operating point after verified explanation",
        },
      },
      {
        tool_name: "focus_3d_element",
        args: {
          part_id: firstPart,
          camera_preset: spec.scene_3d_spec.default_camera_preset,
          annotation_text: `${targetNode.label} Verified`,
          explode_factor: 0,
        },
      },
    ],
    socratesConfirm: `Crystal clear — causal mechanism for ${targetNode.label} verified!`,
  };
}
