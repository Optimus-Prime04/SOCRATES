import React from "react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { UnifiedModuleSpecSchema } from "@contracts/moduleSpec";
import { buildDefault2DLabCode, LabSandbox } from "@/components/lab/LabSandbox";
import { CURRICULUM_MODULES } from "@/lib/curriculum";
import {
  evaluateSourceEquations,
  sampleParametricCurve,
} from "@/lib/math/evalMath";
import { CACHED_DEMO_PRESETS, getPresetById } from "@/lib/presets";
import {
  BASE_OBSIDIAN,
  BASE_SURFACE,
  contrastRatio,
  guardThemePalette,
  relativeLuminance,
} from "@/lib/theme/contrastGuard";
import {
  evaluateLocalSocratesTurn,
  getDemoMisconceptionScript,
  getStarterPromptChips,
} from "@/lib/voice/socratesEngine";
import { dispatchSocratesToolCalls } from "@/lib/voice/toolDispatcher";
import { createStudioStore, useStudioStore } from "@/store/useStudioStore";

describe("Phase 2 & 3 Verification: Presets, Mathjs, Contrast Guard, Sandpack & E2E Flow", () => {
  it("loads all 3 cached presets synchronously and passes strict Zod schema + mathjs checks", () => {
    expect(CACHED_DEMO_PRESETS).toHaveLength(3);

    for (const preset of CACHED_DEMO_PRESETS) {
      const parsed = UnifiedModuleSpecSchema.safeParse(preset);
      expect(parsed.success).toBe(true);

      const defaults: Record<string, number> = {};
      for (const v of preset.variables) defaults[v.id] = v.default;

      const eqs = evaluateSourceEquations(preset.source_equations, defaults);
      expect(eqs.every((e) => e.value !== null && Number.isFinite(e.value))).toBe(
        true,
      );

      for (const curve of preset.scene_3d_spec.parametric_curves) {
        const pts = sampleParametricCurve(curve, defaults);
        expect(pts.length).toBe(curve.samples);
        expect(
          pts.every(([x, y, z]) => [x, y, z].every(Number.isFinite)),
        ).toBe(true);
      }
    }

    // Spot-check physics values on Projectile Motion defaults (v0=22, theta=45, g=9.8)
    const proj = getPresetById("projectile_motion_3d")!;
    const projOut = evaluateSourceEquations(proj.source_equations, {
      v0: 22,
      theta_deg: 45,
      g: 9.8,
    });
    const rangeEq = projOut.find((e) => e.output_var === "R")!;
    expect(rangeEq.value).toBeCloseTo((22 * 22) / 9.8, 2);
  });

  it("enforces WCAG 4.5:1 contrast and dark scene luminance in guardThemePalette", () => {
    const hostilePalette = {
      accent_primary: "#1E293B", // Too dark against #111827
      accent_secondary: "#0F172A", // Too dark against #111827
      emissive_glow: "#334155",
      scene_bg_tint: "#FFFFFF", // Way too bright for 3D scene bg
      palette_rationale: "Hostile low-contrast test input",
    };

    const guarded = guardThemePalette(hostilePalette, "Physics");
    expect(
      contrastRatio(guarded.palette.accent_primary, BASE_SURFACE),
    ).toBeGreaterThanOrEqual(4.5);
    expect(
      contrastRatio(guarded.palette.accent_secondary, BASE_SURFACE),
    ).toBeGreaterThanOrEqual(4.5);
    expect(
      contrastRatio(guarded.palette.emissive_glow, BASE_OBSIDIAN),
    ).toBeGreaterThanOrEqual(4.5);
    expect(relativeLuminance(guarded.palette.scene_bg_tint)).toBeLessThanOrEqual(
      0.035,
    );
    expect(guarded.adjusted_fields.length).toBe(4);
  });

  it("builds self-contained Sandpack 2D lab code with postMessage telemetry & error hooks", () => {
    const rc = getPresetById("rc_em_field_3d")!;
    const code = buildDefault2DLabCode(rc);
    expect(code).toContain("LAB_READY");
    expect(code).toContain("LAB_SET_PARAMS");
    expect(code).toContain("LAB_TELEMETRY");
    expect(code).toContain("LAB_RUNTIME_ERROR");
  });

  it("runs end-to-end loop on all 3 presets: Load Preset -> Misconception (Red + 3D steer) -> Fix (Green)", () => {
    const store = createStudioStore();

    for (const preset of CACHED_DEMO_PRESETS) {
      store.getState().loadModule(preset);
      const script = getDemoMisconceptionScript(store.getState().module_spec);

      const badRes = dispatchSocratesToolCalls(script.misconceptionCalls, store);
      expect(badRes.every((r) => r.ok)).toBe(true);
      expect(
        store.getState().module_spec.concept_graph.nodes.some((n) => n.status === "red"),
      ).toBe(true);
      expect(store.getState().last_param_source).toBe("voice_agent");

      const fixRes = dispatchSocratesToolCalls(script.fixCalls, store);
      expect(fixRes.every((r) => r.ok)).toBe(true);
      expect(
        store.getState().module_spec.concept_graph.nodes.some((n) => n.status === "green"),
      ).toBe(true);
    }

    // Prediction mission unlock + reveal check
    store.getState().loadModule(getPresetById("enzyme_kinetics_3d")!);
    store.getState().setMissionLocked(true);
    store.getState().setManualParam("S_mM", 25); // Ignored while locked
    expect(store.getState().lab_params.S_mM).toBe(8);

    store.getState().submitMissionPrediction("mission_competitive_vmax", 1);
    expect(store.getState().mission_locked).toBe(false);
    expect(store.getState().lab_params.S_mM).toBe(35);
    expect(store.getState().lab_params.I_mM).toBe(8);
    expect(store.getState().previous_lab_params).not.toBeNull();

    // Reset params clears ghost snapshot and restores defaults
    store.getState().resetLabParams();
    expect(store.getState().lab_params.S_mM).toBe(8);
    expect(store.getState().previous_lab_params).toBeNull();

    // Toggle pin comparison snapshots current params cleanly
    store.getState().togglePinComparison();
    expect(store.getState().previous_lab_params?.S_mM).toBe(8);

    // Domain Socratic turn coverage across RC & Enzyme presets + starter chips
    const rc = getPresetById("rc_em_field_3d")!;
    expect(getStarterPromptChips(rc).length).toBeGreaterThanOrEqual(2);
    const rcTurn = evaluateLocalSocratesTurn(
      "Increasing resistance cuts Q_max because less charge flows.",
      rc,
      { V_src: 12, R_kohm: 5, C_uF: 100, d_mm: 4 },
    );
    expect(rcTurn.tool_calls[0]).toMatchObject({
      tool_name: "update_node_mastery",
      args: { node_id: "rc_time_constant", status: "red" },
    });

    const enzTurn = evaluateLocalSocratesTurn(
      "Competitive inhibitor permanently lowers Vmax.",
      getPresetById("enzyme_kinetics_3d")!,
      { S_mM: 8, Vmax: 60, Km: 5, I_mM: 0, Ki: 4 },
    );
    expect(enzTurn.tool_calls[0]).toMatchObject({
      tool_name: "update_node_mastery",
      args: { node_id: "competitive_inhibition", status: "red" },
    });

    // Verify all 12 Grade 10/11/12 curriculum labs pass Misconception -> Fix Socratic loops cleanly
    for (const card of CURRICULUM_MODULES) {
      store.getState().loadModule(card.spec);
      const replay = getDemoMisconceptionScript(store.getState().module_spec);
      expect(replay.socratesProbe.length).toBeGreaterThan(15);
      expect(dispatchSocratesToolCalls(replay.misconceptionCalls, store).every((r) => r.ok)).toBe(true);
      expect(dispatchSocratesToolCalls(replay.fixCalls, store).every((r) => r.ok)).toBe(true);
    }
  });

  it("renders instant Precision 2D Plot with multi-curve SVG telemetry and Ghost overlay", () => {
    const refraction = CURRICULUM_MODULES.find(
      (m) => m.spec.module_id === "g10_light_refraction",
    )!.spec;
    useStudioStore.getState().loadModule(refraction);
    useStudioStore.getState().togglePinComparison();
    render(<LabSandbox />);
    expect(screen.getByRole("button", { name: /Precision Plot/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Sandpack/i })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: /2D plot/i })).toBeInTheDocument();
    expect(screen.getByText(/Ghost Baseline/i)).toBeInTheDocument();
  });
});
