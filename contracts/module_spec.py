from __future__ import annotations

import re
from typing import Annotated, Literal, Union

from pydantic import BaseModel, ConfigDict, Field, model_validator

HexColor = Annotated[str, Field(pattern=r"^#[0-9A-Fa-f]{6}$")]
VisualMode = Literal["3d_diagram", "2d_lab", "hybrid"]
NodeMasteryStatus = Literal["untested", "red", "amber", "green"]
ScenePartShape = Literal[
    "sphere", "box", "cylinder", "cone", "torus", "tube", "plane"
]
Vec3 = tuple[float, float, float]
Expr3 = tuple[
    Annotated[str, Field(min_length=1)],
    Annotated[str, Field(min_length=1)],
    Annotated[str, Field(min_length=1)],
]


class StrictBaseModel(BaseModel):
    model_config = ConfigDict(extra="forbid")


class ThemePalette(StrictBaseModel):
    accent_primary: HexColor
    accent_secondary: HexColor
    emissive_glow: HexColor
    scene_bg_tint: HexColor
    palette_rationale: str = Field(min_length=1)


class ConceptNode(StrictBaseModel):
    id: str = Field(min_length=1)
    label: str = Field(min_length=1)
    summary: str = Field(min_length=1)
    status: NodeMasteryStatus
    linked_vars: list[str]
    linked_3d_part_ids: list[str]
    common_misconceptions: list[str]
    evidence_quote: str | None = None
    missing_concept: str | None = None


class ConceptEdge(StrictBaseModel):
    id: str = Field(min_length=1)
    source: str = Field(min_length=1)
    target: str = Field(min_length=1)
    relation: str = Field(min_length=1)


class ConceptGraph(StrictBaseModel):
    nodes: list[ConceptNode] = Field(min_length=1)
    edges: list[ConceptEdge]


class SourceEquation(StrictBaseModel):
    id: str = Field(min_length=1)
    label: str = Field(min_length=1)
    latex: str = Field(min_length=1)
    expr: str = Field(min_length=1)
    output_var: str = Field(min_length=1)
    output_unit: str


class VariableSpec(StrictBaseModel):
    id: str = Field(min_length=1)
    label: str = Field(min_length=1)
    symbol: str = Field(min_length=1)
    unit: str
    min: float
    max: float
    step: float = Field(gt=0)
    default: float

    @model_validator(mode="after")
    def validate_bounds(self) -> VariableSpec:
        if not re.match(r"^[A-Za-z_][A-Za-z0-9_]*$", self.id):
            raise ValueError(f"Invalid variable symbol id: {self.id}")
        if self.min >= self.max:
            raise ValueError(f"Variable {self.id} min must be less than max")
        if not (self.min <= self.default <= self.max):
            raise ValueError(
                f"Variable {self.id} default ({self.default}) must lie in [{self.min}, {self.max}]"
            )
        return self


class CameraPreset(StrictBaseModel):
    position: Vec3
    target: Vec3
    fov: float = Field(ge=15, le=110)


class SceneLighting(StrictBaseModel):
    ambient_intensity: float = Field(ge=0, le=5)
    key_light_position: Vec3
    key_light_intensity: float = Field(ge=0, le=10)
    rim_light_color: HexColor


class Scene3DPart(StrictBaseModel):
    id: str = Field(min_length=1)
    label: str = Field(min_length=1)
    shape: ScenePartShape
    position: Vec3
    position_expr: Expr3 | None = None
    rotation: Vec3
    rotation_expr: Expr3 | None = None
    scale: Vec3
    scale_expr: Expr3 | None = None
    color: HexColor
    opacity: float = Field(ge=0, le=1)
    metalness: float = Field(ge=0, le=1)
    roughness: float = Field(ge=0, le=1)
    wireframe: bool
    cutaway_supported: bool
    explode_offset: Vec3
    emissive: HexColor | None = None
    linked_var: str | None = None


class VectorArrow3D(StrictBaseModel):
    id: str = Field(min_length=1)
    label: str = Field(min_length=1)
    origin_expr: Expr3
    direction_expr: Expr3
    scale_factor: float = Field(gt=0)
    color: HexColor
    linked_var: str | None = None


class ParametricCurve3D(StrictBaseModel):
    id: str = Field(min_length=1)
    label: str = Field(min_length=1)
    t_min_expr: str = Field(min_length=1)
    t_max_expr: str = Field(min_length=1)
    samples: int = Field(ge=2, le=300)
    x_expr: str = Field(min_length=1)
    y_expr: str = Field(min_length=1)
    z_expr: str = Field(min_length=1)
    color: HexColor
    line_width: float = Field(gt=0)
    marker_sphere: bool
    marker_color: HexColor | None = None


class CalloutLabel3D(StrictBaseModel):
    id: str = Field(min_length=1)
    text: str = Field(min_length=1)
    value_expr: str | None = None
    unit: str | None = None
    position_expr: Expr3
    part_id: str | None = None
    accent_color: HexColor | None = None


class Scene3DSpec(StrictBaseModel):
    camera_presets: dict[str, CameraPreset]
    default_camera_preset: str = Field(min_length=1)
    lighting: SceneLighting
    parts: list[Scene3DPart]
    vector_arrows: list[VectorArrow3D]
    parametric_curves: list[ParametricCurve3D]
    callout_labels: list[CalloutLabel3D]

    @model_validator(mode="after")
    def validate_default_camera(self) -> Scene3DSpec:
        if self.default_camera_preset not in self.camera_presets:
            raise ValueError(
                f"default_camera_preset '{self.default_camera_preset}' missing from camera_presets"
            )
        return self


class PredictionMission(StrictBaseModel):
    id: str = Field(min_length=1)
    prompt: str = Field(min_length=1)
    choices: list[str] = Field(min_length=2)
    correct_choice_index: int = Field(ge=0)
    explanation: str = Field(min_length=1)
    target_node_id: str = Field(min_length=1)
    starting_params: dict[str, float]
    reveal_params: dict[str, float]

    @model_validator(mode="after")
    def validate_choice_index(self) -> PredictionMission:
        if self.correct_choice_index >= len(self.choices):
            raise ValueError("correct_choice_index out of bounds for choices")
        return self


class UnifiedModuleSpec(StrictBaseModel):
    module_id: str = Field(min_length=1)
    title: str = Field(min_length=1)
    subject: str = Field(min_length=1)
    visual_mode: VisualMode
    theme_palette: ThemePalette
    concept_graph: ConceptGraph
    source_equations: list[SourceEquation] = Field(min_length=1)
    variables: list[VariableSpec] = Field(min_length=1)
    scene_3d_spec: Scene3DSpec
    prediction_missions: list[PredictionMission]
    source_excerpt: str | None = None
    source_image_url: str | None = None
    custom_lab_code: str | None = None

    @model_validator(mode="after")
    def validate_cross_references(self) -> UnifiedModuleSpec:
        node_ids = {n.id for n in self.concept_graph.nodes}
        var_ids = {v.id for v in self.variables}

        for edge in self.concept_graph.edges:
            if edge.source not in node_ids:
                raise ValueError(f"Edge {edge.id} references unknown source {edge.source}")
            if edge.target not in node_ids:
                raise ValueError(f"Edge {edge.id} references unknown target {edge.target}")

        for node in self.concept_graph.nodes:
            for var_id in node.linked_vars:
                if var_id not in var_ids:
                    raise ValueError(
                        f"Node {node.id} links unknown variable {var_id}"
                    )

        for mission in self.prediction_missions:
            if mission.target_node_id not in node_ids:
                raise ValueError(
                    f"Mission {mission.id} targets unknown node {mission.target_node_id}"
                )

        return self


# Strict 4-tool contracts for Socrates AI
class UpdateNodeMasteryArgs(StrictBaseModel):
    node_id: str = Field(min_length=1)
    status: NodeMasteryStatus
    evidence_quote: str = Field(min_length=1)
    missing_concept: str | None = None


class SetLabParametersArgs(StrictBaseModel):
    params: dict[str, float]
    highlight_variable: str | None = None
    reason: str = Field(min_length=1)


class Focus3DElementArgs(StrictBaseModel):
    part_id: str | None = None
    camera_preset: str | None = None
    annotation_text: str | None = None
    explode_factor: float | None = Field(default=None, ge=0, le=1)


class UnlockNextMissionArgs(StrictBaseModel):
    mission_id: str = Field(min_length=1)
    summary_feedback: str = Field(min_length=1)


class UpdateNodeMasteryCall(StrictBaseModel):
    tool_name: Literal["update_node_mastery"]
    args: UpdateNodeMasteryArgs


class SetLabParametersCall(StrictBaseModel):
    tool_name: Literal["set_lab_parameters"]
    args: SetLabParametersArgs


class Focus3DElementCall(StrictBaseModel):
    tool_name: Literal["focus_3d_element"]
    args: Focus3DElementArgs


class UnlockNextMissionCall(StrictBaseModel):
    tool_name: Literal["unlock_next_mission"]
    args: UnlockNextMissionArgs


SocratesToolCall = Annotated[
    Union[
        UpdateNodeMasteryCall,
        SetLabParametersCall,
        Focus3DElementCall,
        UnlockNextMissionCall,
    ],
    Field(discriminator="tool_name"),
]
