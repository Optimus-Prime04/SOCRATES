import type { UnifiedModuleSpec } from "@contracts/moduleSpec";

export interface WhatIfScenario {
  id: string;
  label: string;
  badge: string;
  highlight_var: string;
  params: Record<string, number>;
  reason: string;
}

const SCENARIO_PRESETS: Record<string, WhatIfScenario[]> = {
  g10_light_refraction: [
    {
      id: "water_133",
      label: "Water (n=1.33)",
      badge: "Gentle bend",
      highlight_var: "n2",
      params: { theta_deg: 45, n2: 1.33 },
      reason: "Water (n2 = 1.33) slows light to 2.26 x 10^8 m/s — compare dashed ghost beam.",
    },
    {
      id: "glass_150",
      label: "Crown Glass",
      badge: "n = 1.50",
      highlight_var: "n2",
      params: { theta_deg: 40, n2: 1.5 },
      reason: "Standard crown glass slab (n2 = 1.50) yields wave speed 2.00 x 10^8 m/s.",
    },
    {
      id: "diamond_240",
      label: "Diamond (n=2.40)",
      badge: "Steep bend",
      highlight_var: "n2",
      params: { theta_deg: 55, n2: 2.4 },
      reason: "Diamond crystal compresses wavelength sharply, snapping the ray toward normal.",
    },
  ],
  g10_ohms_electricity: [
    {
      id: "safe_6v",
      label: "6V Low Load",
      badge: "6 W",
      highlight_var: "voltage_v",
      params: { voltage_v: 6, resistance_ohm: 6 },
      reason: "Half voltage (6 V) cuts current by 2x and Joule heating by 4x (6 W).",
    },
    {
      id: "nominal_12v",
      label: "12V Circuit",
      badge: "24 W",
      highlight_var: "voltage_v",
      params: { voltage_v: 12, resistance_ohm: 6 },
      reason: "Nominal bench circuit: I = 2.00 A, coil dissipates 24 W.",
    },
    {
      id: "surge_24v",
      label: "24V Overheat",
      badge: "96 W!",
      highlight_var: "voltage_v",
      params: { voltage_v: 24, resistance_ohm: 6 },
      reason: "Doubling 12 V -> 24 V quadruples coil heating power to 96 W (V^2 law)!",
    },
  ],
  g10_solenoid_magnetism: [
    {
      id: "low_coil",
      label: "Sparse Coil",
      badge: "5 turns/cm",
      highlight_var: "turns_per_cm",
      params: { current_a: 3, turns_per_cm: 5 },
      reason: "Wide turn spacing drops core flux density B = mu0 * n * I.",
    },
    {
      id: "std_solenoid",
      label: "Standard Core",
      badge: "15 turns/cm",
      highlight_var: "turns_per_cm",
      params: { current_a: 5, turns_per_cm: 15 },
      reason: "Balanced solenoid turn density yields crisp uniform core flux.",
    },
    {
      id: "dense_electromagnet",
      label: "High-Tesla Core",
      badge: "30 turns/cm",
      highlight_var: "turns_per_cm",
      params: { current_a: 11, turns_per_cm: 30 },
      reason: "Dense windings + high current surge axis magnetic field by ~6x.",
    },
  ],
  enzyme_kinetics_3d: [
    {
      id: "linear_low_s",
      label: "Unsaturated",
      badge: "[S] < Km",
      highlight_var: "S_mM",
      params: { S_mM: 2, Vmax: 60, Km: 5, I_mM: 0, Ki: 4 },
      reason: "Low substrate concentration keeps active sites mostly free (near linear slope).",
    },
    {
      id: "vmax_saturate",
      label: "Active-Site Sat.",
      badge: "High [S]",
      highlight_var: "S_mM",
      params: { S_mM: 35, Vmax: 60, Km: 5, I_mM: 0, Ki: 4 },
      reason: "Saturated active sites cap velocity near Vmax regardless of extra [S].",
    },
    {
      id: "blocked_inhibitor",
      label: "Inhibitor Spike",
      badge: "Apparent Km^",
      highlight_var: "I_mM",
      params: { S_mM: 8, Vmax: 60, Km: 5, I_mM: 14, Ki: 4 },
      reason: "Competitive inhibitor competes for active sites, lifting apparent Km.",
    },
  ],
  g10_life_processes_enzyme: [
    {
      id: "fasting_low_s",
      label: "Low Substrate",
      badge: "2 mM",
      highlight_var: "S_mM",
      params: { S_mM: 2, Vmax: 60, Km: 5, I_mM: 0, Ki: 4 },
      reason: "Spare enzyme active sites react proportionally to added substrate.",
    },
    {
      id: "optimal_digestion",
      label: "Peak Catalysis",
      badge: "32 mM",
      highlight_var: "S_mM",
      params: { S_mM: 32, Vmax: 60, Km: 5, I_mM: 0, Ki: 4 },
      reason: "Almost every amylase/pepsin pocket is occupied — rate approaches Vmax.",
    },
    {
      id: "inhibited_site",
      label: "Inhibited",
      badge: "[I]=12 mM",
      highlight_var: "I_mM",
      params: { S_mM: 8, Vmax: 60, Km: 5, I_mM: 12, Ki: 4 },
      reason: "Competitor blocks catalytic cleft; higher substrate needed to restore speed.",
    },
  ],
  projectile_motion_3d: [
    {
      id: "angle_30",
      label: "30° Flat Drive",
      badge: "Low arc",
      highlight_var: "theta_deg",
      params: { v0: 22, theta_deg: 30, g: 9.8 },
      reason: "Complementary 30° launch matches 60° horizontal range with half flight time.",
    },
    {
      id: "angle_45",
      label: "45° Peak Range",
      badge: "Max R",
      highlight_var: "theta_deg",
      params: { v0: 22, theta_deg: 45, g: 9.8 },
      reason: "sin(2*45°) = 1.0 maximizes horizontal range on level terrain.",
    },
    {
      id: "moon_gravity",
      label: "Moon Gravity",
      badge: "g = 1.62",
      highlight_var: "g",
      params: { v0: 22, theta_deg: 45, g: 1.62 },
      reason: "Lunar gravity (1.62 m/s^2) stretches projectile trajectory ~6x farther!",
    },
  ],
  g11_harmonic_oscillator: [
    {
      id: "stiff_spring",
      label: "Stiff Coil",
      badge: "k = 65",
      highlight_var: "k_spring",
      params: { k_spring: 65, mass_kg: 1.5, amp_m: 1.0 },
      reason: "Higher spring constant k raises angular frequency omega = sqrt(k/m).",
    },
    {
      id: "heavy_mass",
      label: "Heavy Block",
      badge: "8 kg slow",
      highlight_var: "mass_kg",
      params: { k_spring: 25, mass_kg: 8.0, amp_m: 1.0 },
      reason: "Greater inertia slows oscillation period T = 2*pi*sqrt(m/k).",
    },
    {
      id: "double_amp",
      label: "2x Amplitude",
      badge: "Same T!",
      highlight_var: "amp_m",
      params: { k_spring: 25, mass_kg: 2.0, amp_m: 1.8 },
      reason: "Amplitude quadruples total energy (0.5*k*A^2) while period T stays invariant!",
    },
  ],
  g11_orbital_gravitation: [
    {
      id: "leo_fast",
      label: "Low Earth Orbit",
      badge: "7.2 Mm",
      highlight_var: "orbit_r",
      params: { orbit_r: 7.2, mass_mult: 1.0 },
      reason: "Tighter orbital radius requires higher tangential speed v = sqrt(GM/r).",
    },
    {
      id: "high_geo",
      label: "High Altitude",
      badge: "22 Mm slow",
      highlight_var: "orbit_r",
      params: { orbit_r: 22.0, mass_mult: 1.0 },
      reason: "Farther orbit lowers both gravitational pull and required orbital velocity.",
    },
    {
      id: "super_planet",
      label: "2.5x Planet Mass",
      badge: "Deep well",
      highlight_var: "mass_mult",
      params: { orbit_r: 10.0, mass_mult: 2.5 },
      reason: "Stronger central gravity boosts both orbital and escape speeds.",
    },
  ],
  g11_bohr_atomic_model: [
    {
      id: "ground_n1",
      label: "Ground (n=1)",
      badge: "-13.6 eV",
      highlight_var: "quantum_n",
      params: { quantum_n: 1, atomic_z: 1 },
      reason: "Innermost Bohr K-shell has tightest radius and deepest negative energy.",
    },
    {
      id: "balmer_n3",
      label: "Excited (n=3)",
      badge: "9x radius",
      highlight_var: "quantum_n",
      params: { quantum_n: 3, atomic_z: 1 },
      reason: "Bohr radius expands as n^2 while quantized speed drops as 1/n.",
    },
    {
      id: "li_ion_z3",
      label: "Li²⁺ Ion (Z=3)",
      badge: "Tighter pull",
      highlight_var: "atomic_z",
      params: { quantum_n: 2, atomic_z: 3 },
      reason: "Tripling nuclear charge Z pulls orbitals 3x closer and multiplies |E| by 9x.",
    },
  ],
  rc_em_field_3d: [
    {
      id: "fast_rc",
      label: "Fast Charge",
      badge: "Small R*C",
      highlight_var: "R_kohm",
      params: { V_src: 12, R_kohm: 2, C_uF: 30, d_mm: 4 },
      reason: "Small RC product cuts time constant tau = R*C so capacitor charges rapidly.",
    },
    {
      id: "tight_plates",
      label: "Narrow Gap",
      badge: "d = 1.5 mm",
      highlight_var: "d_mm",
      params: { V_src: 12, R_kohm: 5, C_uF: 100, d_mm: 1.5 },
      reason: "Halving plate spacing d intensifies uniform electric field E = V/d.",
    },
    {
      id: "high_volt_slow",
      label: "22V Heavy Tank",
      badge: "Max Energy",
      highlight_var: "V_src",
      params: { V_src: 22, R_kohm: 14, C_uF: 180, d_mm: 4 },
      reason: "High voltage & capacitance quadratically boost stored energy U = 0.5*C*V^2.",
    },
  ],
  g12_ac_lcr_resonance: [
    {
      id: "low_cap_dom",
      label: "Capacitive (< f₀)",
      badge: "Xc > XL",
      highlight_var: "freq_hz",
      params: { freq_hz: 24, ind_mh: 200, cap_uf: 50, res_ohm: 30 },
      reason: "At low frequency, capacitive reactance Xc dominates inductive reactance XL.",
    },
    {
      id: "resonance_peak",
      label: "Resonance f₀",
      badge: "Z = R min!",
      highlight_var: "freq_hz",
      params: { freq_hz: 50, ind_mh: 200, cap_uf: 50, res_ohm: 30 },
      reason: "At resonance XL == Xc cancels net reactance, minimizing impedance Z = R!",
    },
    {
      id: "high_ind_dom",
      label: "Inductive (> f₀)",
      badge: "XL > Xc",
      highlight_var: "freq_hz",
      params: { freq_hz: 96, ind_mh: 200, cap_uf: 50, res_ohm: 30 },
      reason: "High drive frequency raises inductive opposition XL = 2*pi*f*L.",
    },
  ],
  g12_ray_optics_lens: [
    {
      id: "beyond_2f",
      label: "Beyond 2f",
      badge: "Diminished",
      highlight_var: "obj_dist_m",
      params: { focal_m: 0.8, obj_dist_m: 2.6, obj_h_m: 0.8 },
      reason: "Object placed beyond 2f forms a diminished inverted real image between f and 2f.",
    },
    {
      id: "at_2f",
      label: "Equal Size (2f)",
      badge: "m = -1",
      highlight_var: "obj_dist_m",
      params: { focal_m: 0.8, obj_dist_m: 1.6, obj_h_m: 0.8 },
      reason: "At u = 2f = 1.6 m, the lens focuses an exact unit-magnification real image at v = 2f.",
    },
    {
      id: "bright_zoom",
      label: "Short Focus f=0.55",
      badge: "Strong power",
      highlight_var: "focal_m",
      params: { focal_m: 0.55, obj_dist_m: 1.8, obj_h_m: 1.0 },
      reason: "Shorter focal length means higher optical power P = 1/f and steeper convergence.",
    },
  ],
  g12_chemical_kinetics: [
    {
      id: "cold_slow",
      label: "Cold 270 K",
      badge: "Few collisions",
      highlight_var: "temp_k",
      params: { temp_k: 270, ea_kj: 45, freq_a: 400 },
      reason: "Cooling lowers the Maxwell-Boltzmann tail above activation barrier Ea.",
    },
    {
      id: "hot_surge",
      label: "Thermal 460 K",
      badge: "Exp. surge",
      highlight_var: "temp_k",
      params: { temp_k: 460, ea_kj: 45, freq_a: 400 },
      reason: "Raising T multiplies rate constant k exponentially via e^(-Ea/RT).",
    },
    {
      id: "catalyst_drop",
      label: "Catalyst Path",
      badge: "Low Ea",
      highlight_var: "ea_kj",
      params: { temp_k: 320, ea_kj: 22, freq_a: 400 },
      reason: "Catalyst lowers Ea barrier dramatically so molecules react at room temp.",
    },
  ],
};

export function getWhatIfScenariosForModule(
  spec: UnifiedModuleSpec,
): WhatIfScenario[] {
  const direct = SCENARIO_PRESETS[spec.module_id];
  if (direct && direct.length > 0) {
    return direct;
  }

  // Fallback for Photo-to-3D / custom topic modules: craft 3 physical regimes dynamically
  const v0 = spec.variables[0];
  if (!v0) return [];
  const baseParams: Record<string, number> = {};
  for (const v of spec.variables) baseParams[v.id] = v.default;

  return [
    {
      id: "custom_low",
      label: `Low ${v0.symbol}`,
      badge: `${v0.min} ${v0.unit}`.trim(),
      highlight_var: v0.id,
      params: { ...baseParams, [v0.id]: v0.min },
      reason: `Lower bound regime with ${v0.label} at ${v0.min}${v0.unit}.`,
    },
    {
      id: "custom_default",
      label: "Baseline",
      badge: `${v0.default} ${v0.unit}`.trim(),
      highlight_var: v0.id,
      params: baseParams,
      reason: `Standard equilibrium parameter values for ${spec.title}.`,
    },
    {
      id: "custom_peak",
      label: `Peak ${v0.symbol}`,
      badge: `${v0.max} ${v0.unit}`.trim(),
      highlight_var: v0.id,
      params: { ...baseParams, [v0.id]: v0.max },
      reason: `Upper limit test with ${v0.label} pushed to ${v0.max}${v0.unit}.`,
    },
  ];
}
