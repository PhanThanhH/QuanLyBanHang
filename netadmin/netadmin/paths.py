"""Locate bundled resources, working both when run from source and when frozen
into a single-file executable by PyInstaller.

Profile lookup order when frozen (e.g. netadmin.exe):
  1. a ``profiles/`` folder sitting next to the executable -- so users can add
     or edit device profiles without rebuilding the exe (the plugin model still
     works for the packaged app);
  2. the ``profiles/`` folder bundled inside the executable, as a fallback.

When run from source it is simply the repo's ``profiles/`` directory.
"""

from __future__ import annotations

import sys
from pathlib import Path


def is_frozen() -> bool:
    return bool(getattr(sys, "frozen", False))


def default_profile_dir() -> Path:
    if is_frozen():
        exe_dir = Path(sys.executable).resolve().parent
        external = exe_dir / "profiles"
        if external.is_dir():
            return external
        meipass = getattr(sys, "_MEIPASS", None)
        if meipass:
            bundled = Path(meipass) / "profiles"
            if bundled.is_dir():
                return bundled
        return external  # may not exist yet; caller handles empty
    # running from source: <repo>/netadmin/.. /profiles
    return Path(__file__).resolve().parent.parent / "profiles"


def asset_path(name: str) -> Path:
    """Locate a bundled asset file (e.g. an icon), frozen or from source."""
    if is_frozen():
        meipass = getattr(sys, "_MEIPASS", None)
        if meipass:
            cand = Path(meipass) / "assets" / name
            if cand.exists():
                return cand
        return Path(sys.executable).resolve().parent / "assets" / name
    return Path(__file__).resolve().parent.parent / "assets" / name
