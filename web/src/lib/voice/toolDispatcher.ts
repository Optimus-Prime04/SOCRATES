import type { StoreApi } from "zustand";
import {
  SocratesToolCallSchema,
  type SocratesToolCall,
  type UnifiedModuleSpec,
} from "@contracts/moduleSpec";
import { useStudioStore, type StudioState } from "@/store/useStudioStore";

export interface DispatchResult {
  ok: boolean;
  tool_name: string;
  error?: string;
  summary: string;
}

function getAllValid3DPartIds(spec: UnifiedModuleSpec): Set<string> {
  const ids = new Set<string>();
  for (const p of spec.scene_3d_spec.parts) ids.add(p.id);
  for (const a of spec.scene_3d_spec.vector_arrows) ids.add(a.id);
  for (const c of spec.scene_3d_spec.parametric_curves) ids.add(c.id);
  for (const l of spec.scene_3d_spec.callout_labels) ids.add(l.id);
  return ids;
}

export function dispatchSocratesToolCall(
  rawToolCall: unknown,
  storeApi: StoreApi<StudioState> = useStudioStore,
): DispatchResult {
  const parsed = SocratesToolCallSchema.safeParse(rawToolCall);
  const state = storeApi.getState();

  if (!parsed.success) {
    const toolName =
      typeof rawToolCall === "object" &&
      rawToolCall !== null &&
      "tool_name" in rawToolCall &&
      typeof (rawToolCall as { tool_name?: unknown }).tool_name === "string"
        ? (rawToolCall as { tool_name: string }).tool_name
        : "unknown";
    const errMsg = parsed.error.issues
      .map((i) => `${i.path.join(".") || "root"}: ${i.message}`)
      .join("; ");
    state.logToolAudit({
      tool_name: toolName,
      accepted: false,
      summary: `Rejected malformed tool call: ${errMsg}`,
    });
    return {
      ok: false,
      tool_name: toolName,
      error: errMsg,
      summary: `Rejected ${toolName}`,
    };
  }

  const call: SocratesToolCall = parsed.data;
  const spec = state.module_spec;

  switch (call.tool_name) {
    case "update_node_mastery": {
      const exists = spec.concept_graph.nodes.some(
        (n) => n.id === call.args.node_id,
      );
      if (!exists) {
        const msg = `Unknown concept node_id: ${call.args.node_id}`;
        state.logToolAudit({
          tool_name: call.tool_name,
          accepted: false,
          summary: msg,
        });
        return { ok: false, tool_name: call.tool_name, error: msg, summary: msg };
      }
      state.updateNodeMastery(call.args);
      const summary = `${call.args.node_id} -> ${call.args.status.toUpperCase()}`;
      state.logToolAudit({
        tool_name: call.tool_name,
        accepted: true,
        summary,
      });
      return { ok: true, tool_name: call.tool_name, summary };
    }

    case "set_lab_parameters": {
      const paramEntries = Object.entries(call.args.params);
      if (paramEntries.length === 0) {
        const msg = "set_lab_parameters requires at least one parameter";
        state.logToolAudit({
          tool_name: call.tool_name,
          accepted: false,
          summary: msg,
        });
        return { ok: false, tool_name: call.tool_name, error: msg, summary: msg };
      }

      const validVarIds = new Set(spec.variables.map((v) => v.id));
      for (const [varId] of paramEntries) {
        if (!validVarIds.has(varId)) {
          const msg = `Unknown variable id in params: ${varId}`;
          state.logToolAudit({
            tool_name: call.tool_name,
            accepted: false,
            summary: msg,
          });
          return { ok: false, tool_name: call.tool_name, error: msg, summary: msg };
        }
      }

      if (
        call.args.highlight_variable &&
        !validVarIds.has(call.args.highlight_variable)
      ) {
        const msg = `Unknown highlight_variable: ${call.args.highlight_variable}`;
        state.logToolAudit({
          tool_name: call.tool_name,
          accepted: false,
          summary: msg,
        });
        return { ok: false, tool_name: call.tool_name, error: msg, summary: msg };
      }

      state.applyVoiceParams(
        call.args.params,
        call.args.highlight_variable,
        call.args.reason,
        "voice_agent",
      );
      const summary = paramEntries.map(([k, v]) => `${k}=${v}`).join(", ");
      state.logToolAudit({
        tool_name: call.tool_name,
        accepted: true,
        summary,
      });
      return { ok: true, tool_name: call.tool_name, summary };
    }

    case "focus_3d_element": {
      const validParts = getAllValid3DPartIds(spec);
      if (call.args.part_id && !validParts.has(call.args.part_id)) {
        const msg = `Unknown 3D part_id: ${call.args.part_id}`;
        state.logToolAudit({
          tool_name: call.tool_name,
          accepted: false,
          summary: msg,
        });
        return { ok: false, tool_name: call.tool_name, error: msg, summary: msg };
      }
      if (
        call.args.camera_preset &&
        !Object.prototype.hasOwnProperty.call(
          spec.scene_3d_spec.camera_presets,
          call.args.camera_preset,
        )
      ) {
        const msg = `Unknown camera_preset: ${call.args.camera_preset}`;
        state.logToolAudit({
          tool_name: call.tool_name,
          accepted: false,
          summary: msg,
        });
        return { ok: false, tool_name: call.tool_name, error: msg, summary: msg };
      }

      state.focus3DElement(call.args);
      const summary = [
        call.args.part_id ? `part=${call.args.part_id}` : null,
        call.args.camera_preset ? `cam=${call.args.camera_preset}` : null,
      ]
        .filter(Boolean)
        .join(" ") || "scene focus";
      state.logToolAudit({
        tool_name: call.tool_name,
        accepted: true,
        summary,
      });
      return { ok: true, tool_name: call.tool_name, summary };
    }

    case "unlock_next_mission": {
      const missionExists = spec.prediction_missions.some(
        (m) => m.id === call.args.mission_id,
      );
      if (!missionExists) {
        const msg = `Unknown mission_id: ${call.args.mission_id}`;
        state.logToolAudit({
          tool_name: call.tool_name,
          accepted: false,
          summary: msg,
        });
        return { ok: false, tool_name: call.tool_name, error: msg, summary: msg };
      }
      state.unlockNextMission(call.args);
      const summary = `Unlocked mission ${call.args.mission_id}`;
      state.logToolAudit({
        tool_name: call.tool_name,
        accepted: true,
        summary,
      });
      return { ok: true, tool_name: call.tool_name, summary };
    }
  }
}

export function dispatchSocratesToolCalls(
  rawCalls: unknown[],
  storeApi: StoreApi<StudioState> = useStudioStore,
): DispatchResult[] {
  return rawCalls.map((call) => dispatchSocratesToolCall(call, storeApi));
}
