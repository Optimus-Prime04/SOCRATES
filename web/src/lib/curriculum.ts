import { UnifiedModuleSpecSchema, type UnifiedModuleSpec } from "@contracts/moduleSpec";
import type { GradeLevel } from "@/lib/auth/googleAuth";
import {
  G10_LIGHT_REFRACTION_SPEC,
  G10_OHMS_ELECTRICITY_SPEC,
  G10_SOLENOID_MAGNETISM_SPEC,
  G11_BOHR_ATOMIC_SPEC,
  G11_ORBITAL_GRAVITATION_SPEC,
  G12_AC_LCR_RESONANCE_SPEC,
  G12_CHEMICAL_KINETICS_SPEC,
  G12_RAY_OPTICS_LENS_SPEC,
} from "@/lib/curriculumSpecs";
import projectileRaw from "@fixtures/projectile_motion.json";
import rcEmFieldRaw from "@fixtures/rc_em_field.json";
import enzymeKineticsRaw from "@fixtures/enzyme_kinetics.json";

export interface GradeCatalogMeta {
  grade: GradeLevel;
  title: string;
  board_label: string;
  subtitle: string;
  focus_topics: string[];
}

export type CurriculumSubjectFilter =
  | "All"
  | "Physics"
  | "Chemistry"
  | "Biology"
  | "Mathematics";

export interface GradeModuleCard {
  grade: GradeLevel;
  subject: Exclude<CurriculumSubjectFilter, "All">;
  chapter: string;
  subject_tag: string;
  duration_min: number;
  accent_gradient: string;
  spec: UnifiedModuleSpec;
}

export interface SyllabusChapter {
  id: string;
  chapter_no: string;
  title: string;
  subject: Exclude<CurriculumSubjectFilter, "All">;
  unit: string;
  key_concepts: string[];
  linked_module_id?: string;
}

const BASE_PROJECTILE = UnifiedModuleSpecSchema.parse(projectileRaw);
const BASE_RC = UnifiedModuleSpecSchema.parse(rcEmFieldRaw);
const BASE_ENZYME = UnifiedModuleSpecSchema.parse(enzymeKineticsRaw);

const HARMONIC_OSCILLATOR_SPEC: UnifiedModuleSpec = UnifiedModuleSpecSchema.parse({
  module_id: "g11_harmonic_oscillator",
  title: "Simple Harmonic Spring Oscillator",
  subject: "Physics · Grade 11 (Ch 13 Oscillations)",
  visual_mode: "3d_diagram",
  theme_palette: {
    accent_primary: "#06B6D4",
    accent_secondary: "#6366F1",
    emissive_glow: "#22D3EE",
    scene_bg_tint: "#071324",
    palette_rationale: "Cyan and indigo harmonic waves on matte obsidian.",
  },
  concept_graph: {
    nodes: [
      {
        id: "restoring_force",
        label: "Hooke's Restoring Force",
        summary: "Spring force F = -k*x always opposes displacement x from equilibrium.",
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
        label: "Natural Frequency (sqrt(k/m))",
        summary: "Angular frequency omega = sqrt(k/m) depends on stiffness k and mass m, independent of amplitude A.",
        status: "untested",
        linked_vars: ["k_spring", "mass_kg"],
        linked_3d_part_ids: ["oscillating_mass", "shm_curve"],
        common_misconceptions: [
          "Assuming larger amplitude makes the oscillator complete cycles faster",
        ],
        evidence_quote: null,
        missing_concept: null,
      },
      {
        id: "energy_exchange",
        label: "Kinetic-Potential Energy Conservation",
        summary: "Total mechanical energy E = 0.5*k*A^2 transfers smoothly between spring potential and kinetic energy.",
        status: "untested",
        linked_vars: ["k_spring", "amp_m"],
        linked_3d_part_ids: ["energy_callout", "shm_curve"],
        common_misconceptions: [
          "Thinking total mechanical energy drops to zero at equilibrium",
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
      isometric: { position: [5.8, 4.2, 8.8], target: [0.5, 1.3, 0], fov: 45 },
      side: { position: [0.5, 1.6, 10.2], target: [0.5, 1.3, 0], fov: 42 },
      top: { position: [0.5, 10.5, 0.01], target: [0.5, 1.0, 0], fov: 45 },
    },
    default_camera_preset: "isometric",
    lighting: {
      ambient_intensity: 0.65,
      key_light_position: [6, 10, 6],
      key_light_intensity: 2.0,
      rim_light_color: "#22D3EE",
    },
    parts: [
      {
        id: "anchor_wall",
        label: "Fixed Wall Anchor",
        shape: "box",
        position: [-4.2, 1.5, 0],
        position_expr: null,
        rotation: [0, 0, 0],
        rotation_expr: null,
        scale: [0.35, 2.2, 1.8],
        scale_expr: null,
        color: "#334155",
        opacity: 1.0,
        metalness: 0.6,
        roughness: 0.35,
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
        position: [-2.7, 1.5, 0],
        position_expr: [
          "-4.01 + 0.5 * (2.21 - 0.5 * (0.45 + 0.06 * mass_kg) + amp_m * cos(progress * 2 * pi))",
          "1.5",
          "0",
        ],
        rotation: [0, 0, 1.5708],
        rotation_expr: null,
        scale: [0.26, 2.2, 0.26],
        scale_expr: [
          "0.22 + 0.002 * k_spring",
          "2.21 - 0.5 * (0.45 + 0.06 * mass_kg) + amp_m * cos(progress * 2 * pi)",
          "0.22 + 0.002 * k_spring",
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
        position: [-1.4, 1.5, 0],
        position_expr: ["-1.8 + amp_m * cos(progress * 2 * pi)", "1.5", "0"],
        rotation: [0, 0, 0],
        rotation_expr: null,
        scale: [0.7, 0.7, 0.7],
        scale_expr: [
          "0.45 + 0.06 * mass_kg",
          "0.45 + 0.06 * mass_kg",
          "0.45 + 0.06 * mass_kg",
        ],
        color: "#D97706",
        opacity: 1.0,
        metalness: 0.85,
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
        label: "F = -kx",
        origin_expr: ["-1.8 + amp_m * cos(progress * 2 * pi)", "2.2", "0"],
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
        y_expr: "0.4 + 2.2 * t",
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
        samples: 80,
        x_expr: "0.8 + (t / 6.28318) * 3.8",
        y_expr: "1.5 + 0.65 * amp_m * cos(t * sqrt(k_spring / mass_kg) / 3.5)",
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
        text: "Energy E",
        value_expr: "0.5 * k_spring * amp_m^2",
        unit: "J",
        position_expr: ["2.7", "2.8", "0"],
        part_id: "shm_curve",
        accent_color: "#22D3EE",
      },
    ],
  },
  prediction_missions: [
    {
      id: "mission_shm_amplitude",
      prompt:
        "If you double oscillation amplitude A while keeping spring stiffness k and mass m fixed, what happens to period T?",
      choices: [
        "Period T doubles because the mass travels twice as far",
        "Period T stays identical because restoring force scales proportionally with A",
        "Period T is cut in half",
        "Period T drops to zero",
      ],
      correct_choice_index: 1,
      explanation:
        "In simple harmonic motion, T = 2*pi*sqrt(m/k) is independent of amplitude A because larger displacement yields proportionally greater restoring force.",
      target_node_id: "natural_frequency",
      starting_params: { k_spring: 25, mass_kg: 2, amp_m: 0.8 },
      reveal_params: { k_spring: 25, mass_kg: 2, amp_m: 1.8 },
    },
  ],
  source_excerpt:
    "NCERT Class 11 Physics Ch 13 — Oscillations: Hooke's law F = -kx produces simple harmonic motion with angular frequency ω = √(k/m) and period T = 2π√(m/k).",
  source_image_url: null,
  custom_lab_code: null,
});

export const GRADE_CATALOG: GradeCatalogMeta[] = [
  {
    grade: 10,
    title: "Grade 10",
    board_label: "NCERT / CBSE Class 10 Science & Maths",
    subtitle: "Light Refraction, Electricity, Magnetic Solenoids & Life Processes",
    focus_topics: [
      "Ch 9 Light – Reflection & Refraction",
      "Ch 11 Electricity & Ch 12 Solenoid Field",
      "Ch 1–5 Chemical Reactions & Life Processes",
    ],
  },
  {
    grade: 11,
    title: "Grade 11",
    board_label: "NCERT / CBSE Class 11 Physics, Chemistry, Bio & Maths",
    subtitle: "2D Kinematics, Gravitation, Oscillations & Bohr Atomic Structure",
    focus_topics: [
      "Ch 3 Motion in a Plane & Ch 7 Gravitation",
      "Ch 13 Oscillations & Simple Harmonic Motion",
      "Chem Ch 2 Structure of Atom & Bio Biomolecules",
    ],
  },
  {
    grade: 12,
    title: "Grade 12",
    board_label: "NCERT / CBSE Class 12 Physics, Chemistry, Bio & Maths",
    subtitle: "Capacitance, Alternating Current LCR, Ray Optics & Chemical Kinetics",
    focus_topics: [
      "Ch 2 Capacitance & Ch 7 AC LCR Resonance",
      "Ch 9 Ray Optics Lenses & Wave Phenomena",
      "Chem Ch 3 Kinetics & Bio Enzyme/Biotech Models",
    ],
  },
];

export const CURRICULUM_MODULES: GradeModuleCard[] = [
  // GRADE 10 — 4 DISTINCT INTERACTIVE 3D LABS
  {
    grade: 10,
    subject: "Physics",
    chapter: "Ch 9 · Light: Reflection & Refraction",
    subject_tag: "Physics · Grade 10",
    duration_min: 12,
    accent_gradient: "from-sky-500/20 to-indigo-600/5",
    spec: G10_LIGHT_REFRACTION_SPEC,
  },
  {
    grade: 10,
    subject: "Physics",
    chapter: "Ch 11 · Electricity & Joule Heating",
    subject_tag: "Physics · Grade 10",
    duration_min: 12,
    accent_gradient: "from-amber-500/20 to-blue-600/5",
    spec: G10_OHMS_ELECTRICITY_SPEC,
  },
  {
    grade: 10,
    subject: "Physics",
    chapter: "Ch 12 · Magnetic Effects of Current",
    subject_tag: "Physics · Grade 10",
    duration_min: 14,
    accent_gradient: "from-cyan-500/20 to-violet-600/5",
    spec: G10_SOLENOID_MAGNETISM_SPEC,
  },
  {
    grade: 10,
    subject: "Biology",
    chapter: "Ch 5 · Life Processes (Enzyme Action)",
    subject_tag: "Biology · Grade 10",
    duration_min: 10,
    accent_gradient: "from-emerald-500/20 to-teal-600/5",
    spec: UnifiedModuleSpecSchema.parse({
      ...BASE_ENZYME,
      module_id: "g10_life_processes_enzyme",
      title: "Life Processes: Bio-Catalysts & Saturation",
      subject: "Biology · Grade 10 (Ch 5 Life Processes)",
      source_excerpt:
        "NCERT Class 10 Science Ch 5: Bio-catalysts (enzymes such as amylase and pepsin) accelerate nutrient breakdown via active-site binding until active sites saturate.",
    }),
  },

  // GRADE 11 — 4 DISTINCT INTERACTIVE 3D LABS
  {
    grade: 11,
    subject: "Physics",
    chapter: "Ch 3 · Motion in a Plane (Projectile)",
    subject_tag: "Physics · Grade 11",
    duration_min: 15,
    accent_gradient: "from-cyan-500/20 to-indigo-600/5",
    spec: BASE_PROJECTILE,
  },
  {
    grade: 11,
    subject: "Physics",
    chapter: "Ch 13 · Oscillations & Harmonic Waves",
    subject_tag: "Physics · Grade 11",
    duration_min: 15,
    accent_gradient: "from-indigo-500/20 to-sky-600/5",
    spec: HARMONIC_OSCILLATOR_SPEC,
  },
  {
    grade: 11,
    subject: "Physics",
    chapter: "Ch 7 · Gravitation & Escape Speed",
    subject_tag: "Physics · Grade 11",
    duration_min: 14,
    accent_gradient: "from-blue-500/20 to-cyan-600/5",
    spec: G11_ORBITAL_GRAVITATION_SPEC,
  },
  {
    grade: 11,
    subject: "Chemistry",
    chapter: "Ch 2 · Structure of Atom (Bohr Orbits)",
    subject_tag: "Chemistry · Grade 11",
    duration_min: 14,
    accent_gradient: "from-teal-500/20 to-purple-600/5",
    spec: G11_BOHR_ATOMIC_SPEC,
  },

  // GRADE 12 — 4 DISTINCT INTERACTIVE 3D LABS
  {
    grade: 12,
    subject: "Physics",
    chapter: "Ch 2 · Electrostatic Potential & Capacitance",
    subject_tag: "Physics · Grade 12",
    duration_min: 16,
    accent_gradient: "from-amber-500/20 to-indigo-600/5",
    spec: BASE_RC,
  },
  {
    grade: 12,
    subject: "Physics",
    chapter: "Ch 7 · Alternating Current (Series LCR)",
    subject_tag: "Physics · Grade 12",
    duration_min: 18,
    accent_gradient: "from-amber-500/20 to-sky-600/5",
    spec: G12_AC_LCR_RESONANCE_SPEC,
  },
  {
    grade: 12,
    subject: "Physics",
    chapter: "Ch 9 · Ray Optics & Optical Instruments",
    subject_tag: "Physics · Grade 12",
    duration_min: 16,
    accent_gradient: "from-cyan-500/20 to-blue-600/5",
    spec: G12_RAY_OPTICS_LENS_SPEC,
  },
  {
    grade: 12,
    subject: "Chemistry",
    chapter: "Ch 3 · Chemical Kinetics (Arrhenius Law)",
    subject_tag: "Chemistry · Grade 12",
    duration_min: 16,
    accent_gradient: "from-teal-500/20 to-violet-600/5",
    spec: G12_CHEMICAL_KINETICS_SPEC,
  },
];

export const GRADE_SYLLABUS_PORTION: Record<GradeLevel, SyllabusChapter[]> = {
  10: [
    {
      id: "g10_sci_1",
      chapter_no: "Sci Ch 1",
      title: "Chemical Reactions and Equations",
      subject: "Chemistry",
      unit: "Chemical Substances",
      key_concepts: ["Balanced equations", "Redox & displacement", "Exothermic collision"],
    },
    {
      id: "g10_sci_2",
      chapter_no: "Sci Ch 2",
      title: "Acids, Bases and Salts",
      subject: "Chemistry",
      unit: "Chemical Substances",
      key_concepts: ["pH logarithmic scale", "Neutralization", "Chlor-alkali process"],
    },
    {
      id: "g10_sci_3",
      chapter_no: "Sci Ch 3",
      title: "Metals and Non-metals",
      subject: "Chemistry",
      unit: "Chemical Substances",
      key_concepts: ["Reactivity series", "Ionic bonding", "Corrosion prevention"],
    },
    {
      id: "g10_sci_4",
      chapter_no: "Sci Ch 4",
      title: "Carbon and its Compounds",
      subject: "Chemistry",
      unit: "Chemical Substances",
      key_concepts: ["Catenation", "Functional groups", "Homologous series"],
    },
    {
      id: "g10_sci_5",
      chapter_no: "Sci Ch 5",
      title: "Life Processes",
      subject: "Biology",
      unit: "World of the Living",
      key_concepts: ["Enzyme bio-catalysis", "Respiration ATP", "Photosynthesis transport"],
      linked_module_id: "g10_life_processes_enzyme",
    },
    {
      id: "g10_sci_6",
      chapter_no: "Sci Ch 6",
      title: "Control and Coordination",
      subject: "Biology",
      unit: "World of the Living",
      key_concepts: ["Neuron impulse arc", "Plant tropism", "Endocrine hormones"],
    },
    {
      id: "g10_sci_7",
      chapter_no: "Sci Ch 7–8",
      title: "Reproduction & Heredity",
      subject: "Biology",
      unit: "World of the Living",
      key_concepts: ["Mendel monohybrid traits", "DNA replication", "Sex determination"],
    },
    {
      id: "g10_sci_9",
      chapter_no: "Sci Ch 9",
      title: "Light – Reflection and Refraction",
      subject: "Physics",
      unit: "Natural Phenomena",
      key_concepts: ["Snell's Law n1 sin θ1 = n2 sin θ2", "Mirror/Lens formula", "Phase speed c/n"],
      linked_module_id: "g10_light_refraction",
    },
    {
      id: "g10_sci_10",
      chapter_no: "Sci Ch 10",
      title: "The Human Eye and the Colourful World",
      subject: "Physics",
      unit: "Natural Phenomena",
      key_concepts: ["Prism dispersion", "Accommodation", "Rayleigh scattering"],
    },
    {
      id: "g10_sci_11",
      chapter_no: "Sci Ch 11",
      title: "Electricity",
      subject: "Physics",
      unit: "Effects of Current",
      key_concepts: ["Ohm's law V = IR", "Series/Parallel", "Joule heating P = V²/R"],
      linked_module_id: "g10_ohms_electricity",
    },
    {
      id: "g10_sci_12",
      chapter_no: "Sci Ch 12",
      title: "Magnetic Effects of Electric Current",
      subject: "Physics",
      unit: "Effects of Current",
      key_concepts: ["Solenoid B-field", "Right-hand thumb rule", "Fleming's left-hand rule"],
      linked_module_id: "g10_solenoid_magnetism",
    },
    {
      id: "g10_math_trig",
      chapter_no: "Math Ch 8–9",
      title: "Trigonometry & Heights / Distances",
      subject: "Mathematics",
      unit: "Trigonometry",
      key_concepts: ["sin/cos/tan ratios", "Angles of elevation", "Identities"],
    },
    {
      id: "g10_math_quad",
      chapter_no: "Math Ch 4–5",
      title: "Quadratic Equations & Arithmetic Progressions",
      subject: "Mathematics",
      unit: "Algebra",
      key_concepts: ["Discriminant roots", "Parabola vertex", "nth term & sum"],
    },
  ],
  11: [
    {
      id: "g11_phy_2",
      chapter_no: "Phy Ch 2",
      title: "Motion in a Straight Line",
      subject: "Physics",
      unit: "Kinematics",
      key_concepts: ["Instantaneous velocity", "Kinematic equations", "v-t area"],
    },
    {
      id: "g11_phy_3",
      chapter_no: "Phy Ch 3",
      title: "Motion in a Plane",
      subject: "Physics",
      unit: "Kinematics",
      key_concepts: ["Vector decomposition", "Projectile parabolic range", "45° symmetry"],
      linked_module_id: "projectile_motion_3d",
    },
    {
      id: "g11_phy_4_5",
      chapter_no: "Phy Ch 4–5",
      title: "Laws of Motion & Work-Energy-Power",
      subject: "Physics",
      unit: "Dynamics",
      key_concepts: ["Newton F = ma", "Friction vectors", "Work-energy theorem"],
    },
    {
      id: "g11_phy_6",
      chapter_no: "Phy Ch 6",
      title: "System of Particles and Rotational Motion",
      subject: "Physics",
      unit: "Rigid Body",
      key_concepts: ["Torque τ = r × F", "Moment of inertia", "Angular momentum"],
    },
    {
      id: "g11_phy_7",
      chapter_no: "Phy Ch 7",
      title: "Gravitation",
      subject: "Physics",
      unit: "Gravitation",
      key_concepts: ["Kepler orbits", "Orbital velocity √(GM/r)", "Escape velocity √(2GM/r)"],
      linked_module_id: "g11_orbital_gravitation",
    },
    {
      id: "g11_phy_11",
      chapter_no: "Phy Ch 11",
      title: "Thermodynamics",
      subject: "Physics",
      unit: "Thermal Physics",
      key_concepts: ["First law dQ = dU + dW", "Carnot cycle", "Adiabatic vs Isothermal"],
    },
    {
      id: "g11_phy_13_14",
      chapter_no: "Phy Ch 13–14",
      title: "Oscillations and Waves",
      subject: "Physics",
      unit: "Oscillations & Waves",
      key_concepts: ["Hooke's law F = -kx", "SHM period 2π√(m/k)", "Standing waves"],
      linked_module_id: "g11_harmonic_oscillator",
    },
    {
      id: "g11_chem_2",
      chapter_no: "Chem Ch 2",
      title: "Structure of Atom",
      subject: "Chemistry",
      unit: "Atomic Quantum",
      key_concepts: ["Bohr quantized radii n²/Z", "Bound energy -13.6 Z²/n² eV", "Orbitals"],
      linked_module_id: "g11_bohr_atomic_model",
    },
    {
      id: "g11_chem_4_6",
      chapter_no: "Chem Ch 4 & 6",
      title: "Chemical Bonding & Equilibrium",
      subject: "Chemistry",
      unit: "Structure & Equilibria",
      key_concepts: ["VSEPR geometry", "Hybridization", "Le Chatelier equilibrium Kc"],
    },
    {
      id: "g11_bio_9",
      chapter_no: "Bio Ch 9",
      title: "Biomolecules & Enzymatic Catalysis",
      subject: "Biology",
      unit: "Cell Structure & Function",
      key_concepts: ["Active-site cleft", "Activation lowering", "Km affinity"],
    },
    {
      id: "g11_math_calc",
      chapter_no: "Math Ch 10–12",
      title: "Conic Sections, 3D Geometry & Derivatives",
      subject: "Mathematics",
      unit: "Coordinate & Calculus",
      key_concepts: ["Parabola/Ellipse focus", "Limits & slope derivatives", "3D vectors"],
    },
  ],
  12: [
    {
      id: "g12_phy_1_2",
      chapter_no: "Phy Ch 1–2",
      title: "Electric Charges, Potential & Capacitance",
      subject: "Physics",
      unit: "Electrostatics",
      key_concepts: ["Plate E-field E = V/d", "Capacitance C", "RC time constant τ = RC"],
      linked_module_id: "rc_em_field_3d",
    },
    {
      id: "g12_phy_3_4",
      chapter_no: "Phy Ch 3–4",
      title: "Current Electricity & Moving Charges Magnetism",
      subject: "Physics",
      unit: "Current & Magnetism",
      key_concepts: ["Kirchhoff rules", "Biot-Savart field", "Lorentz force qv × B"],
    },
    {
      id: "g12_phy_6_7",
      chapter_no: "Phy Ch 6–7",
      title: "EM Induction & Alternating Current",
      subject: "Physics",
      unit: "EMI & AC",
      key_concepts: ["Faraday flux", "Series LCR impedance Z", "Resonance f₀ = 1/2π√LC"],
      linked_module_id: "g12_ac_lcr_resonance",
    },
    {
      id: "g12_phy_9",
      chapter_no: "Phy Ch 9",
      title: "Ray Optics and Optical Instruments",
      subject: "Physics",
      unit: "Optics",
      key_concepts: ["Thin lens 1/f = 1/v - 1/u", "Real/virtual image", "Magnification v/u"],
      linked_module_id: "g12_ray_optics_lens",
    },
    {
      id: "g12_phy_10_11",
      chapter_no: "Phy Ch 10–11",
      title: "Wave Optics & Dual Nature of Radiation",
      subject: "Physics",
      unit: "Modern & Wave Optics",
      key_concepts: ["Young interference fringes", "Photoelectric threshold", "de Broglie λ"],
    },
    {
      id: "g12_chem_2",
      chapter_no: "Chem Ch 2",
      title: "Electrochemistry",
      subject: "Chemistry",
      unit: "Physical Chemistry",
      key_concepts: ["Nernst potential E", "Galvanic cell EMF", "Molar conductivity"],
    },
    {
      id: "g12_chem_3",
      chapter_no: "Chem Ch 3",
      title: "Chemical Kinetics",
      subject: "Chemistry",
      unit: "Physical Chemistry",
      key_concepts: ["First-order half-life", "Arrhenius k = A e^(-Ea/RT)", "Catalyst Ea"],
      linked_module_id: "g12_chemical_kinetics",
    },
    {
      id: "g12_bio_biotech",
      chapter_no: "Bio Ch 9–10",
      title: "Biotechnology & Enzyme Applications",
      subject: "Biology",
      unit: "Biotechnology",
      key_concepts: ["PCR & restriction enzymes", "Michaelis inhibition", "Gene vectors"],
    },
    {
      id: "g12_math_calc",
      chapter_no: "Math Ch 5–11",
      title: "Calculus, Differential Equations & 3D Vectors",
      subject: "Mathematics",
      unit: "Calculus & Vectors",
      key_concepts: ["Chain rule & maxima", "Definite integrals", "3D line-plane skew"],
    },
  ],
};

export function getModulesForGrade(grade: GradeLevel): GradeModuleCard[] {
  return CURRICULUM_MODULES.filter((item) => item.grade === grade);
}

export function getSyllabusForGrade(grade: GradeLevel): SyllabusChapter[] {
  return GRADE_SYLLABUS_PORTION[grade];
}

export function findCurriculumModuleById(
  moduleId: string,
): GradeModuleCard | undefined {
  return CURRICULUM_MODULES.find((item) => item.spec.module_id === moduleId);
}
