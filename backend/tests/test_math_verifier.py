import json
from pathlib import Path

import pytest

from contracts.module_spec import UnifiedModuleSpec
from verify.math_verifier import verify_module_math

FIXTURES_DIR = Path(__file__).resolve().parents[2] / "fixtures"


@pytest.mark.parametrize(
    "fixture_name",
    [
        "projectile_motion.json",
        "rc_em_field.json",
        "enzyme_kinetics.json",
    ],
)
def test_all_presets_pass_pydantic_and_sympy_verifier(fixture_name: str) -> None:
    raw = json.loads((FIXTURES_DIR / fixture_name).read_text(encoding="utf-8"))
    spec = UnifiedModuleSpec.model_validate(raw)
    report = verify_module_math(spec)
    assert report.passed, f"{fixture_name} failed SymPy verification: {report.errors}"
    assert all(r.valid for r in report.equation_results)


def test_verifier_catches_undeclared_symbol_and_zero_division() -> None:
    raw = json.loads(
        (FIXTURES_DIR / "projectile_motion.json").read_text(encoding="utf-8")
    )
    raw["source_equations"][0]["expr"] = "v0 * unknown_factor"
    spec = UnifiedModuleSpec.model_validate(raw)
    report = verify_module_math(spec)
    assert not report.passed
    assert any("unknown_factor" in err for err in report.errors)

    # Zero-division at min boundary (let's make g min=0 -> division by zero in range)
    raw2 = json.loads(
        (FIXTURES_DIR / "projectile_motion.json").read_text(encoding="utf-8")
    )
    raw2["variables"][2]["min"] = 0.0
    spec2 = UnifiedModuleSpec.model_validate(raw2)
    report2 = verify_module_math(spec2)
    assert not report2.passed
    assert len(report2.errors) >= 1

    # Unsafe Python injection attempt blocked by AST whitelist
    raw3 = json.loads(
        (FIXTURES_DIR / "projectile_motion.json").read_text(encoding="utf-8")
    )
    raw3["source_equations"][0]["expr"] = "__import__('os').system('echo pwned')"
    spec3 = UnifiedModuleSpec.model_validate(raw3)
    report3 = verify_module_math(spec3)
    assert not report3.passed
    assert any("Disallowed" in err for err in report3.errors)
