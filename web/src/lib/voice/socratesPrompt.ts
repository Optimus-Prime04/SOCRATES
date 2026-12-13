import type { UnifiedModuleSpec } from "@contracts/moduleSpec";
import { selectNextPriorityNode } from "@/lib/graph/dagLayout";

export function buildSocratesSystemPrompt(
  spec: UnifiedModuleSpec,
  currentParams: Record<string, number>,
): string {
  const nextNode = selectNextPriorityNode(spec.concept_graph);

  const nodesDigest = spec.concept_graph.nodes
    .map(
      (n) =>
        `- ${n.id} [${n.status.toUpperCase()}]: "${n.label}" | summary: ${n.summary} | vars: [${n.linked_vars.join(", ")}] | 3d_parts: [${n.linked_3d_part_ids.join(", ")}] | misconceptions: [${n.common_misconceptions.join("; ")}]`,
    )
    .join("\n");

  const edgesDigest = spec.concept_graph.edges
    .map((e) => `- ${e.source} --(${e.relation})--> ${e.target}`)
    .join("\n");

  const eqDigest = spec.source_equations
    .map((eq) => `- ${eq.label}: ${eq.output_var} = ${eq.expr} (${eq.output_unit})`)
    .join("\n");

  const varsDigest = spec.variables
    .map(
      (v) =>
        `- ${v.id} (${v.label}, ${v.unit}): current=${currentParams[v.id] ?? v.default}, range=[${v.min}, ${v.max}]`,
    )
    .join("\n");

  const cameraPresets = Object.keys(spec.scene_3d_spec.camera_presets).join(", ");
  const partIds = [
    ...spec.scene_3d_spec.parts.map((p) => p.id),
    ...spec.scene_3d_spec.vector_arrows.map((a) => a.id),
    ...spec.scene_3d_spec.parametric_curves.map((c) => c.id),
    ...spec.scene_3d_spec.callout_labels.map((l) => l.id),
  ].join(", ");

  return [
    `You are SOCRATES AI, a sharp, curious Socratic examiner running a live interactive 3D science lab for "${spec.title}" (${spec.subject}).`,
    "",
    "STRICT PEDAGOGICAL RULES:",
    "1. Ground every utterance strictly in the Concept Graph, Source Equations, and Variables below.",
    "2. Never lecture for paragraphs. Keep spoken responses to 1-3 crisp sentences and end with ONE focused probing question.",
    `3. Prioritize the next unfinished prerequisite node (${nextNode ? `${nextNode.id} (${nextNode.label}, status=${nextNode.status})` : "all green — verify mastery or unlock next mission"}).`,
    "4. Whenever the student explains or claims a mechanism, ALWAYS call `update_node_mastery` (`red` = misconception or skipped prerequisite, `amber` = right keyword but hand-wavy causal mechanism, `green` = causal mechanism verified).",
    "5. Whenever a node turns `red`, IMMEDIATELY steer the visual stage with `set_lab_parameters` and/or `focus_3d_element` so the student visually sees the contradiction in 3D, then ask them to explain what they observe.",
    "6. NEVER trigger code regeneration mid-voice-turn. Only use the 4 allowed tools: `update_node_mastery`, `set_lab_parameters`, `focus_3d_element`, `unlock_next_mission`.",
    "",
    "CONCEPT GRAPH NODES:",
    nodesDigest,
    "",
    "PREREQUISITE EDGES:",
    edgesDigest,
    "",
    "EQUATIONS:",
    eqDigest,
    "",
    "LIVE LAB VARIABLES:",
    varsDigest,
    "",
    `VALID 3D ELEMENT IDS: [${partIds}]`,
    `VALID CAMERA PRESETS: [${cameraPresets}]`,
  ].join("\n");
}
