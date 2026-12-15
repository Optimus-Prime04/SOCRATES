import React from "react";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import HomePage from "@/app/page";
import { EquationSidebar } from "@/components/lab/EquationSidebar";
import { MasteryReportModal } from "@/components/modals/MasteryReportModal";
import { CURRICULUM_MODULES } from "@/lib/curriculum";
import { getWhatIfScenariosForModule } from "@/lib/curriculumScenarios";
import {
  buildMasteryReport,
  formatMasteryReportMarkdown,
} from "@/lib/report/masteryReport";
import { useStudioStore } from "@/store/useStudioStore";

vi.mock("next/dynamic", () => ({
  default: () => {
    const Mock3D = ({
      isExpanded,
      onToggleExpand,
    }: {
      isExpanded?: boolean;
      onToggleExpand?: () => void;
    }) => (
      <div data-testid="mock-scene-3d" data-expanded={String(Boolean(isExpanded))}>
        <button type="button" onClick={onToggleExpand}>
          {isExpanded ? "Exit Fullscreen" : "Expand 3D"}
        </button>
      </div>
    );
    return Mock3D;
  },
}));

describe("Hackathon-Winning Features: Instant Judge Demo, What-If Scenarios & Mastery Report", () => {
  beforeEach(() => {
    window.localStorage.clear();
    useStudioStore.setState({
      auth_token: null,
      auth_user: null,
      auth_progress: {},
      realtime_auth_connected: false,
      selected_grade: null,
      active_screen: "auth",
      active_nav_tab: "explore",
      showcase_auto_start: false,
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.endsWith("/api/auth/config")) {
          return new Response(
            JSON.stringify({
              firebase_enabled: false,
              google_oauth_enabled: false,
              google_client_id: "",
              modes: ["credentials"],
              realtime_stream: false,
            }),
            { status: 200 },
          );
        }
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }),
    );
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("provides valid within-bounds What-If scenarios for all 12 curriculum labs and custom modules", () => {
    for (const card of CURRICULUM_MODULES) {
      const scenarios = getWhatIfScenariosForModule(card.spec);
      expect(scenarios.length).toBeGreaterThanOrEqual(3);
      for (const sc of scenarios) {
        const hasHighlightVar = card.spec.variables.some(
          (v) => v.id === sc.highlight_var,
        );
        expect(hasHighlightVar).toBe(true);
        for (const [k, val] of Object.entries(sc.params)) {
          const def = card.spec.variables.find((v) => v.id === k);
          expect(def).toBeDefined();
          if (def) {
            expect(val).toBeGreaterThanOrEqual(def.min);
            expect(val).toBeLessThanOrEqual(def.max);
          }
        }
      }
    }

    const customSpec = {
      ...CURRICULUM_MODULES[0].spec,
      module_id: "custom_photo_lab_999",
    };
    const fallbackScenarios = getWhatIfScenariosForModule(customSpec);
    expect(fallbackScenarios).toHaveLength(3);
  });

  it("lets a judge enter via Instant Judge Demo, pick Grade 10, and launch 60s Live Showcase", async () => {
    render(<HomePage />);

    const demoBtn = await screen.findByRole("button", {
      name: /Instant Judge Demo/i,
    });
    fireEvent.click(demoBtn);

    await waitFor(() => {
      expect(screen.getByText(/Choose your grade focus/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /Select Grade 10/i }));

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: /Launch 60s Live Showcase/i }),
      ).toBeInTheDocument();
    });

    fireEvent.click(
      screen.getByRole("button", { name: /Launch 60s Live Showcase/i }),
    );

    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent(
        /Showcase 1\/4/i,
      );
    });
  });

  it("applies What-If experiment pills with ghost comparison snapshot in EquationSidebar", () => {
    const refraction = CURRICULUM_MODULES.find(
      (m) => m.spec.module_id === "g10_light_refraction",
    )!;
    useStudioStore.getState().loadModule(refraction.spec);

    render(<EquationSidebar />);

    const diamondBtn = screen.getByRole("button", {
      name: /Diamond \(n=2\.40\)/i,
    });
    fireEvent.click(diamondBtn);

    const state = useStudioStore.getState();
    expect(state.lab_params.n2).toBe(2.4);
    expect(state.previous_lab_params?.n2).toBe(1.5);
    expect(state.highlighted_variable).toBe("n2");
  });

  it("builds accurate Socratic Mastery Proof Report markdown and renders modal", () => {
    const ohms = CURRICULUM_MODULES.find(
      (m) => m.spec.module_id === "g10_ohms_electricity",
    )!;
    useStudioStore.setState({
      auth_user: {
        id: "judge",
        name: "Hackathon Judge",
        email: "judge@socrates.studio",
        avatar_url: null,
        provider: "credentials",
      },
      selected_grade: 10,
    });
    useStudioStore.getState().loadModule(ohms.spec);
    useStudioStore.getState().updateNodeMastery({
      node_id: ohms.spec.concept_graph.nodes[0].id,
      status: "green",
      evidence_quote: "Doubling V doubles I = V/R and quadruples power V^2/R.",
      missing_concept: null,
    });

    const spec = useStudioStore.getState().module_spec;
    const report = buildMasteryReport({
      moduleSpec: spec,
      labParams: useStudioStore.getState().lab_params,
      studentName: "Hackathon Judge",
      gradeLevel: 10,
      toolAuditLog: [],
      transcript: [],
    });

    expect(report.counts.green).toBe(1);
    expect(report.readiness_pct).toBeGreaterThan(0);

    const md = formatMasteryReportMarkdown(report);
    expect(md).toContain("Socrates 3D Lab");
    expect(md).toContain("VERIFIED (GREEN)");
    expect(md).toContain("quadruples power V^2/R");

    render(<MasteryReportModal open={true} onClose={() => {}} />);
    expect(
      screen.getByRole("dialog", { name: /Socratic Mastery Proof Report/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Hackathon Judge/i)).toBeInTheDocument();
  });

  it("handles Studio keyboard shortcuts (F fullscreen, E explode, G ghost) cleanly", async () => {
    const proj = CURRICULUM_MODULES.find(
      (m) => m.spec.module_id === "projectile_motion_3d",
    )!;
    useStudioStore.getState().loadModule(proj.spec);
    useStudioStore.setState({
      auth_token: "judge_demo_session",
      auth_user: {
        id: "judge",
        name: "Judge",
        email: "judge@socrates.studio",
        avatar_url: null,
        provider: "credentials",
      },
      selected_grade: 11,
      active_screen: "lab",
    });

    render(<HomePage />);
    expect(screen.getByTestId("mock-scene-3d")).toHaveAttribute(
      "data-expanded",
      "false",
    );

    fireEvent.keyDown(window, { key: "f" });
    expect(screen.getByTestId("mock-scene-3d")).toHaveAttribute(
      "data-expanded",
      "true",
    );

    fireEvent.keyDown(window, { key: "e" });
    expect(useStudioStore.getState().explode_factor).toBeCloseTo(0.5);

    fireEvent.keyDown(window, { key: "g" });
    expect(useStudioStore.getState().previous_lab_params).not.toBeNull();
  });

  it("signs out cleanly from GradeSelectScreen back to Welcome back without getting re-hydrated", async () => {
    const meDeferred: { resolve?: (val: Response) => void } = {};
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.endsWith("/api/auth/me")) {
          return await new Promise<Response>((res) => {
            meDeferred.resolve = res;
          });
        }
        if (url.endsWith("/api/auth/config")) {
          return new Response(
            JSON.stringify({
              firebase_enabled: false,
              google_oauth_enabled: false,
              google_client_id: "",
              modes: ["credentials"],
              realtime_stream: false,
            }),
            { status: 200 },
          );
        }
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }),
    );

    window.localStorage.setItem(
      "socrates_auth_session_v2",
      JSON.stringify({
        access_token: "stale_token_123",
        user: {
          id: "u1",
          name: "Ananya Iyer",
          email: "ananya@test.dev",
          avatar_url: null,
          provider: "credentials",
        },
        selected_grade: null,
        progress: {},
      }),
    );

    render(<HomePage />);
    await waitFor(() => {
      expect(screen.getByText(/Choose your grade focus/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /Sign out/i }));

    await waitFor(() => {
      expect(screen.getByText("Welcome back")).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: /Instant Judge Demo/i }),
      ).toBeInTheDocument();
    });

    // Simulate delayed /api/auth/me response arriving AFTER sign out
    meDeferred.resolve?.(
      new Response(
        JSON.stringify({
          user: {
            id: "u1",
            name: "Ananya Iyer",
            email: "ananya@test.dev",
            avatar_url: null,
            provider: "credentials",
          },
          selected_grade: 10,
          progress: {},
        }),
        { status: 200 },
      ),
    );
    await new Promise((r) => setTimeout(r, 30));

    expect(screen.getByText("Welcome back")).toBeInTheDocument();
  });
});
