import { z } from "zod";

export const HexColorSchema = z
  .string()
  .regex(/^#[0-9A-Fa-f]{6}$/, "Expected 6-digit hex color like #06B6D4");

export const VisualModeSchema = z.enum(["3d_diagram", "2d_lab", "hybrid"]);

export const NodeMasteryStatusSchema = z.enum([
  "untested",
  "red",
  "amber",
  "green",
]);

export const Vec3Schema = z.tuple([
  z.number().finite(),
  z.number().finite(),
  z.number().finite(),
]);

export const Expr3Schema = z.tuple([
  z.string().min(1),
  z.string().min(1),
  z.string().min(1),
]);

export const ThemePaletteSchema = z.strictObject({
  accent_primary: HexColorSchema,
  accent_secondary: HexColorSchema,
  emissive_glow: HexColorSchema,
  scene_bg_tint: HexColorSchema,
  palette_rationale: z.string().min(1),
});

export const ConceptNodeSchema = z.strictObject({
  id: z.string().min(1),
  label: z.string().min(1),
  summary: z.string().min(1),
  status: NodeMasteryStatusSchema,
  linked_vars: z.array(z.string().min(1)),
  linked_3d_part_ids: z.array(z.string().min(1)),
  common_misconceptions: z.array(z.string().min(1)),
  evidence_quote: z.string().nullable(),
  missing_concept: z.string().nullable(),
});

export const ConceptEdgeSchema = z.strictObject({
  id: z.string().min(1),
  source: z.string().min(1),
  target: z.string().min(1),
  relation: z.string().min(1),
});

export const ConceptGraphSchema = z.strictObject({
  nodes: z.array(ConceptNodeSchema).min(1),
  edges: z.array(ConceptEdgeSchema),
});

export const SourceEquationSchema = z.strictObject({
  id: z.string().min(1),
  label: z.string().min(1),
  latex: z.string().min(1),
  expr: z.string().min(1),
  output_var: z.string().min(1),
  output_unit: z.string(),
});

export const VariableSpecSchema = z
  .strictObject({
    id: z.string().regex(/^[A-Za-z_][A-Za-z0-9_]*$/, "Must be valid math symbol id"),
    label: z.string().min(1),
    symbol: z.string().min(1),
    unit: z.string(),
    min: z.number().finite(),
    max: z.number().finite(),
    step: z.number().finite().positive(),
    default: z.number().finite(),
  })
  .refine((v) => v.min < v.max, {
    message: "Variable min must be strictly less than max",
    path: ["max"],
  })
  .refine((v) => v.default >= v.min && v.default <= v.max, {
    message: "Variable default must lie within [min, max]",
    path: ["default"],
  });

export const CameraPresetSchema = z.strictObject({
  position: Vec3Schema,
  target: Vec3Schema,
  fov: z.number().finite().min(15).max(110),
});

export const SceneLightingSchema = z.strictObject({
  ambient_intensity: z.number().finite().min(0).max(5),
  key_light_position: Vec3Schema,
  key_light_intensity: z.number().finite().min(0).max(10),
  rim_light_color: HexColorSchema,
});

export const ScenePartShapeSchema = z.enum([
  "sphere",
  "box",
  "cylinder",
  "cone",
  "torus",
  "tube",
  "plane",
]);

export const Scene3DPartSchema = z.strictObject({
  id: z.string().min(1),
  label: z.string().min(1),
  shape: ScenePartShapeSchema,
  position: Vec3Schema,
  position_expr: Expr3Schema.nullable(),
  rotation: Vec3Schema,
  rotation_expr: Expr3Schema.nullable(),
  scale: Vec3Schema,
  scale_expr: Expr3Schema.nullable(),
  color: HexColorSchema,
  opacity: z.number().finite().min(0).max(1),
  metalness: z.number().finite().min(0).max(1),
  roughness: z.number().finite().min(0).max(1),
  wireframe: z.boolean(),
  cutaway_supported: z.boolean(),
  explode_offset: Vec3Schema,
  emissive: HexColorSchema.nullable(),
  linked_var: z.string().nullable(),
});

export const VectorArrow3DSchema = z.strictObject({
  id: z.string().min(1),
  label: z.string().min(1),
  origin_expr: Expr3Schema,
  direction_expr: Expr3Schema,
  scale_factor: z.number().finite().positive(),
  color: HexColorSchema,
  linked_var: z.string().nullable(),
});

export const ParametricCurve3DSchema = z.strictObject({
  id: z.string().min(1),
  label: z.string().min(1),
  t_min_expr: z.string().min(1),
  t_max_expr: z.string().min(1),
  samples: z.number().int().min(2).max(300),
  x_expr: z.string().min(1),
  y_expr: z.string().min(1),
  z_expr: z.string().min(1),
  color: HexColorSchema,
  line_width: z.number().finite().positive(),
  marker_sphere: z.boolean(),
  marker_color: HexColorSchema.nullable(),
});

export const CalloutLabel3DSchema = z.strictObject({
  id: z.string().min(1),
  text: z.string().min(1),
  value_expr: z.string().nullable(),
  unit: z.string().nullable(),
  position_expr: Expr3Schema,
  part_id: z.string().nullable(),
  accent_color: HexColorSchema.nullable(),
});

export const Scene3DSpecSchema = z
  .strictObject({
    camera_presets: z.record(z.string(), CameraPresetSchema),
    default_camera_preset: z.string().min(1),
    lighting: SceneLightingSchema,
    parts: z.array(Scene3DPartSchema),
    vector_arrows: z.array(VectorArrow3DSchema),
    parametric_curves: z.array(ParametricCurve3DSchema),
    callout_labels: z.array(CalloutLabel3DSchema),
  })
  .refine(
    (scene) =>
      Object.prototype.hasOwnProperty.call(
        scene.camera_presets,
        scene.default_camera_preset,
      ),
    {
      message: "default_camera_preset must exist in camera_presets",
      path: ["default_camera_preset"],
    },
  );

export const PredictionMissionSchema = z
  .strictObject({
    id: z.string().min(1),
    prompt: z.string().min(1),
    choices: z.array(z.string().min(1)).min(2),
    correct_choice_index: z.number().int().nonnegative(),
    explanation: z.string().min(1),
    target_node_id: z.string().min(1),
    starting_params: z.record(z.string(), z.number().finite()),
    reveal_params: z.record(z.string(), z.number().finite()),
  })
  .refine((m) => m.correct_choice_index < m.choices.length, {
    message: "correct_choice_index must reference a valid choice",
    path: ["correct_choice_index"],
  });

export const UnifiedModuleSpecSchema = z
  .strictObject({
    module_id: z.string().min(1),
    title: z.string().min(1),
    subject: z.string().min(1),
    visual_mode: VisualModeSchema,
    theme_palette: ThemePaletteSchema,
    concept_graph: ConceptGraphSchema,
    source_equations: z.array(SourceEquationSchema).min(1),
    variables: z.array(VariableSpecSchema).min(1),
    scene_3d_spec: Scene3DSpecSchema,
    prediction_missions: z.array(PredictionMissionSchema),
    source_excerpt: z.string().nullable(),
    source_image_url: z.string().nullable(),
    custom_lab_code: z.string().nullable(),
  })
  .superRefine((spec, ctx) => {
    const nodeIds = new Set(spec.concept_graph.nodes.map((n) => n.id));
    const varIds = new Set(spec.variables.map((v) => v.id));

    for (const edge of spec.concept_graph.edges) {
      if (!nodeIds.has(edge.source)) {
        ctx.addIssue({
          code: "custom",
          message: `Edge ${edge.id} references unknown source node ${edge.source}`,
          path: ["concept_graph", "edges"],
        });
      }
      if (!nodeIds.has(edge.target)) {
        ctx.addIssue({
          code: "custom",
          message: `Edge ${edge.id} references unknown target node ${edge.target}`,
          path: ["concept_graph", "edges"],
        });
      }
    }

    for (const node of spec.concept_graph.nodes) {
      for (const vId of node.linked_vars) {
        if (!varIds.has(vId)) {
          ctx.addIssue({
            code: "custom",
            message: `Node ${node.id} links unknown variable ${vId}`,
            path: ["concept_graph", "nodes"],
          });
        }
      }
    }

    for (const mission of spec.prediction_missions) {
      if (!nodeIds.has(mission.target_node_id)) {
        ctx.addIssue({
          code: "custom",
          message: `Mission ${mission.id} references unknown node ${mission.target_node_id}`,
          path: ["prediction_missions"],
        });
      }
    }
  });

// Strict 4-tool contracts for Socrates AI
export const UpdateNodeMasteryArgsSchema = z.strictObject({
  node_id: z.string().min(1),
  status: NodeMasteryStatusSchema,
  evidence_quote: z.string().min(1),
  missing_concept: z.string().nullable(),
});

export const SetLabParametersArgsSchema = z.strictObject({
  params: z.record(z.string(), z.number().finite()),
  highlight_variable: z.string().nullable(),
  reason: z.string().min(1),
});

export const Focus3DElementArgsSchema = z.strictObject({
  part_id: z.string().nullable(),
  camera_preset: z.string().nullable(),
  annotation_text: z.string().nullable(),
  explode_factor: z.number().finite().min(0).max(1).nullable(),
});

export const UnlockNextMissionArgsSchema = z.strictObject({
  mission_id: z.string().min(1),
  summary_feedback: z.string().min(1),
});

export const SocratesToolCallSchema = z.discriminatedUnion("tool_name", [
  z.strictObject({
    tool_name: z.literal("update_node_mastery"),
    args: UpdateNodeMasteryArgsSchema,
  }),
  z.strictObject({
    tool_name: z.literal("set_lab_parameters"),
    args: SetLabParametersArgsSchema,
  }),
  z.strictObject({
    tool_name: z.literal("focus_3d_element"),
    args: Focus3DElementArgsSchema,
  }),
  z.strictObject({
    tool_name: z.literal("unlock_next_mission"),
    args: UnlockNextMissionArgsSchema,
  }),
]);

export type HexColor = z.infer<typeof HexColorSchema>;
export type VisualMode = z.infer<typeof VisualModeSchema>;
export type NodeMasteryStatus = z.infer<typeof NodeMasteryStatusSchema>;
export type ThemePalette = z.infer<typeof ThemePaletteSchema>;
export type ConceptNode = z.infer<typeof ConceptNodeSchema>;
export type ConceptEdge = z.infer<typeof ConceptEdgeSchema>;
export type ConceptGraph = z.infer<typeof ConceptGraphSchema>;
export type SourceEquation = z.infer<typeof SourceEquationSchema>;
export type VariableSpec = z.infer<typeof VariableSpecSchema>;
export type CameraPreset = z.infer<typeof CameraPresetSchema>;
export type Scene3DPart = z.infer<typeof Scene3DPartSchema>;
export type VectorArrow3D = z.infer<typeof VectorArrow3DSchema>;
export type ParametricCurve3D = z.infer<typeof ParametricCurve3DSchema>;
export type CalloutLabel3D = z.infer<typeof CalloutLabel3DSchema>;
export type Scene3DSpec = z.infer<typeof Scene3DSpecSchema>;
export type PredictionMission = z.infer<typeof PredictionMissionSchema>;
export type UnifiedModuleSpec = z.infer<typeof UnifiedModuleSpecSchema>;
export type UpdateNodeMasteryArgs = z.infer<typeof UpdateNodeMasteryArgsSchema>;
export type SetLabParametersArgs = z.infer<typeof SetLabParametersArgsSchema>;
export type Focus3DElementArgs = z.infer<typeof Focus3DElementArgsSchema>;
export type UnlockNextMissionArgs = z.infer<typeof UnlockNextMissionArgsSchema>;
export type SocratesToolCall = z.infer<typeof SocratesToolCallSchema>;
