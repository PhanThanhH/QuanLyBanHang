"""Tests for frozen-aware resource path resolution (PyInstaller)."""

import sys
from pathlib import Path

from netadmin import paths


def test_source_profile_dir_points_at_repo_profiles():
    d = paths.default_profile_dir()
    assert d.name == "profiles"
    assert (d / "generic_openwrt.json").exists()


def test_frozen_prefers_external_profiles(monkeypatch, tmp_path):
    exe = tmp_path / "netadmin"
    exe.write_text("")
    (tmp_path / "profiles").mkdir()
    monkeypatch.setattr(sys, "frozen", True, raising=False)
    monkeypatch.setattr(sys, "executable", str(exe))
    monkeypatch.setattr(sys, "_MEIPASS", str(tmp_path / "bundled"), raising=False)
    assert paths.default_profile_dir() == tmp_path / "profiles"


def test_frozen_falls_back_to_bundled(monkeypatch, tmp_path):
    exe = tmp_path / "netadmin"
    exe.write_text("")
    bundled = tmp_path / "bundled"
    (bundled / "profiles").mkdir(parents=True)
    monkeypatch.setattr(sys, "frozen", True, raising=False)
    monkeypatch.setattr(sys, "executable", str(exe))
    monkeypatch.setattr(sys, "_MEIPASS", str(bundled), raising=False)
    # no external profiles/ next to exe -> bundled one is used
    assert paths.default_profile_dir() == bundled / "profiles"
