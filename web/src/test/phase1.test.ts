import { describe, expect, it } from "vitest";
import {
  SocratesToolCallSchema,
  UnifiedModuleSpecSchema,
} from "@contracts/moduleSpec";
import projectileFixture from "@fixtures/projectile_motion.json";
import { computeLayeredDagLayout } from "@/lib/graph/dagLayout";
import { getDemoMisconceptionScript } from "@/lib/voice/socratesEngine";
import {
  dispatchSocratesToolCall,
  dispatchSocratesToolCalls,
} from "@/lib/voice/toolDispatcher";
import { createStudioStore } from "@/store/useStudioStore";

describe("Phase 1 Gate: Contracts, Dispatcher, Store, and DAG Layout", () => {
  it("(a) UnifiedModuleSpec strictly parses fixtures/projectile_motion.json", () => {
    const parsed = UnifiedModuleSpecSchema.safeParse(projectileFixture);
    expect(parsed.success).toBe(true);
    if (!parsed.success) return;

    expect(parsed.data.module_id).toBe("projectile_motion_3d");
    expect(parsed.data.concept_graph.nodes).toHaveLength(5);
    expect(parsed.data.source_equations).toHaveLength(5);
    expect(parsed.data.variables).toHaveLength(3);
  });

  it("(a2) rejects UnifiedModuleSpec payloads with unknown fields or invalid references", () => {
    const badExtra = { ...projectileFixture, unexpected_field: 123 };
    expect(UnifiedModuleSpecSchema.safeParse(badExtra).success).toBe(false);

    const badRef = {
      ...projectileFixture,
      concept_graph: {
        ...projectileFixture.concept_graph,
        edges: [
          ...projectileFixture.concept_graph.edges,
          {
            id: "broken_edge",
            source: "nonexistent_node",
            target: "range_symmetry",
            relation: "broken",
          },
        ],
      },
    };
    expect(UnifiedModuleSpecSchema.safeParse(badRef).success).toBe(false);
  });

  it("(b) malformed tool calls are rejected by Zod and dispatcher without mutating store", () => {
    const store = createStudioStore();
    const initialTheta = store.getState().lab_params.theta_deg;

    // Unknown tool name
    const unknownTool = SocratesToolCallSchema.safeParse({
      tool_name: "delete_everything",
      args: {},
    });
    expect(unknownTool.success).toBe(false);

    // Wrong arg types (string instead of number)
    const badParamResult = dispatchSocratesToolCall(
      {
        tool_name: "set_lab_parameters",
        args: {
          params: { theta_deg: "sixty" },
          highlight_variable: "theta_deg",
          reason: "bad type",
        },
      },
      store,
    );
    expect(badParamResult.ok).toBe(false);
    expect(store.getState().lab_params.theta_deg).toBe(initialTheta);

    // Unknown node_id rejected semantically
    const badNodeResult = dispatchSocratesToolCall(
      {
        tool_name: "update_node_mastery",
        args: {
          node_id: "non_existent_concept",
          status: "red",
          evidence_quote: "test",
          missing_concept: "missing",
        },
      },
      store,
    );
    expect(badNodeResult.ok).toBe(false);

    // Unknown variable in params rejected semantically
    const unknownVarResult = dispatchSocratesToolCall(
      {
        tool_name: "set_lab_parameters",
        args: {
          params: { imaginary_var: 99 },
          highlight_variable: null,
          reason: "bad var",
        },
      },
      store,
    );
    expect(unknownVarResult.ok).toBe(false);
    expect(store.getState().tool_audit_log.every((entry) => !entry.accepted)).toBe(true);
  });

  it("(c) valid tool replays flip node colors (red -> green) and update lab parameters cleanly", () => {
    const store = createStudioStore();
    const script = getDemoMisconceptionScript(store.getState().module_spec);

    // Trigger misconception replay -> node flips red, theta_deg -> 60, camera -> side
    const misconceptionResults = dispatchSocratesToolCalls(
      script.misconceptionCalls,
      store,
    );
    expect(misconceptionResults.every((r) => r.ok)).toBe(true);

    const afterMisconception = store.getState();
    const targetNode = afterMisconception.module_spec.concept_graph.nodes.find(
      (n) => n.id === "range_symmetry",
    );
    expect(targetNode?.status).toBe("red");
    expect(targetNode?.evidence_quote).toContain("60 degrees");
    expect(afterMisconception.lab_params.theta_deg).toBe(60);
    expect(afterMisconception.last_param_source).toBe("voice_agent");
    expect(afterMisconception.camera_preset).toBe("side");
    expect(afterMisconception.focused_3d_part_id).toBe("target_ring");

    // Trigger Replay Fix -> node flips green, theta_deg -> 45, camera -> isometric
    const fixResults = dispatchSocratesToolCalls(script.fixCalls, store);
    expect(fixResults.every((r) => r.ok)).toBe(true);

    const afterFix = store.getState();
    const fixedNode = afterFix.module_spec.concept_graph.nodes.find(
      (n) => n.id === "range_symmetry",
    );
    expect(fixedNode?.status).toBe("green");
    expect(fixedNode?.missing_concept).toBeNull();
    expect(afterFix.lab_params.theta_deg).toBe(45);
    expect(afterFix.camera_preset).toBe("isometric");
  });

  it("computes deterministic layered DAG coordinates for concept graph", () => {
    const store = createStudioStore();
    const layout = computeLayeredDagLayout(store.getState().module_spec.concept_graph);
    expect(layout).toHaveLength(5);

    const byId = Object.fromEntries(layout.map((item) => [item.node.id, item]));
    expect(byId.velocity_decomposition.layer).toBe(0);
    expect(byId.constant_vx.layer).toBe(1);
    expect(byId.gravity_time_of_flight.layer).toBe(1);
    expect(byId.range_symmetry.layer).toBe(2);
    expect(byId.parabolic_trajectory.layer).toBe(3);
  });
});
