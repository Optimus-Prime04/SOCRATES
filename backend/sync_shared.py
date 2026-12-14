from __future__ import annotations

from pathlib import Path
import shutil

BACKEND_DIR = Path(__file__).resolve().parent
ROOT_DIR = BACKEND_DIR.parent
SHARED_DIR = BACKEND_DIR / "_shared"


def sync_shared_assets() -> None:
    """Mirror repo-root contracts and fixtures into backend/_shared for isolated Python builds."""
    SHARED_DIR.mkdir(parents=True, exist_ok=True)
    for folder in ("contracts", "fixtures"):
        src = ROOT_DIR / folder
        dst = SHARED_DIR / folder
        if not src.exists():
            continue
        if dst.exists():
            shutil.rmtree(dst)
        shutil.copytree(
            src,
            dst,
            ignore=shutil.ignore_patterns("__pycache__", "*.pyc", "*.ts"),
        )


if __name__ == "__main__":
    sync_shared_assets()
