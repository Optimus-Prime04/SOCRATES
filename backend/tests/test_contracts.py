import json
from pathlib import Path

import pytest
from pydantic import TypeAdapter, ValidationError

from contracts.module_spec import SocratesToolCall, UnifiedModuleSpec

FIXTURES_DIR = Path(__file__).resolve().parents[2] / "fixtures"
TOOL_ADAPTER = TypeAdapter(SocratesToolCall)


def test_projectile_fixture_validates_strictly() -> None:
    raw = json.loads((FIXTURES_DIR / "projectile_motion.json").read_text(encoding="utf-8"))
    spec = UnifiedModuleSpec.model_validate(raw)
    assert spec.module_id == "projectile_motion_3d"
    assert len(spec.concept_graph.nodes) == 5
    assert len(spec.source_equations) == 5
    assert len(spec.variables) == 3


def test_extra_fields_forbidden() -> None:
    raw = json.loads((FIXTURES_DIR / "projectile_motion.json").read_text(encoding="utf-8"))
    raw["unexpected_key"] = "should_fail"
    with pytest.raises(ValidationError):
        UnifiedModuleSpec.model_validate(raw)


def test_socrates_tool_calls_pydantic_validation() -> None:
    valid = TOOL_ADAPTER.validate_python(
        {
            "tool_name": "update_node_mastery",
            "args": {
                "node_id": "range_symmetry",
                "status": "red",
                "evidence_quote": "60 degrees goes farther",
                "missing_concept": "vx decreases as cos(theta)",
            },
        }
    )
    assert valid.tool_name == "update_node_mastery"

    with pytest.raises(ValidationError):
        TOOL_ADAPTER.validate_python(
            {
                "tool_name": "set_lab_parameters",
                "args": {
                    "params": {"theta_deg": "not_a_number"},
                    "highlight_variable": None,
                    "reason": "invalid type",
                },
            }
        )
