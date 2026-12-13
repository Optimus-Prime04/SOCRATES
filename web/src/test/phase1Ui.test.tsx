import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { SocratesPanel } from "@/components/voice/SocratesPanel";
import { DEFAULT_MODULE_SPEC, useStudioStore } from "@/store/useStudioStore";

describe("Phase 1 UI Flow: SocratesPanel & Misconception Replay", () => {
  beforeEach(() => {
    useStudioStore.getState().loadModule(DEFAULT_MODULE_SPEC);
  });

  it("renders Push-to-Talk default, switches modes, and replays misconception -> fix cleanly", async () => {
    render(<SocratesPanel />);

    expect(
      screen.getByRole("button", { name: /Hold to Speak/i }),
    ).toBeInTheDocument();

    const replayBtn = screen.getByRole("button", {
      name: /Demo Misconception Replay/i,
    });
    fireEvent.click(replayBtn);

    let state = useStudioStore.getState();
    expect(
      state.module_spec.concept_graph.nodes.find(
        (n) => n.id === "range_symmetry",
      )?.status,
    ).toBe("red");
    expect(state.lab_params.theta_deg).toBe(60);
    expect(state.last_param_source).toBe("voice_agent");

    const fixBtn = await screen.findByRole("button", { name: /Replay Fix/i });
    fireEvent.click(fixBtn);

    state = useStudioStore.getState();
    expect(
      state.module_spec.concept_graph.nodes.find(
        (n) => n.id === "range_symmetry",
      )?.status,
    ).toBe("green");
    expect(state.lab_params.theta_deg).toBe(45);

    fireEvent.click(screen.getByRole("button", { name: "Text" }));
    expect(
      screen.queryByRole("button", { name: /Hold to Speak/i }),
    ).not.toBeInTheDocument();

    const input = screen.getByLabelText(/Teach-back text input/i);
    fireEvent.change(input, {
      target: {
        value:
          "Initial launch velocity splits into independent cos and sin components because orthogonal axes decouple.",
      },
    });
    fireEvent.submit(input.closest("form")!);

    await waitFor(() => {
      const latest = useStudioStore.getState();
      expect(
        latest.module_spec.concept_graph.nodes.find(
          (n) => n.id === "velocity_decomposition",
        )?.status,
      ).toBe("green");
    });
  });
});
