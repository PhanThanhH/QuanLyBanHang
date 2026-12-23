"""Tests for the Tk-free GUI logic (no display / tkinter needed)."""

from pathlib import Path

import pytest

from netadmin.core import load_profiles
from netadmin import gui_support as G

PROFILE_DIR = Path(__file__).resolve().parent.parent / "profiles"


@pytest.fixture
def profiles():
    return load_profiles(PROFILE_DIR)


def test_ordered_fields_required_first(profiles):
    prof = profiles["generic_openwrt"]
    specs = G.ordered_variable_fields(prof)
    # required ones come first
    required_flags = [s.required for s in specs]
    assert required_flags == sorted(required_flags, reverse=True)


def test_ordered_fields_scoped_to_operation(profiles):
    prof = profiles["generic_http_api"]
    status_op = prof.operation("get_status")
    assert G.ordered_variable_fields(prof, status_op) == []
    wifi_op = prof.operation("set_wifi")
    names = {s.name for s in G.ordered_variable_fields(prof, wifi_op)}
    assert names == {"ssid", "wifi_password"}


def test_parse_port():
    assert G.parse_port("") is None
    assert G.parse_port("  ") is None
    assert G.parse_port("2323") == 2323
    with pytest.raises(ValueError):
        G.parse_port("0")
    with pytest.raises(ValueError):
        G.parse_port("99999")
    with pytest.raises(ValueError):
        G.parse_port("abc")


def test_collect_variables_drops_blanks():
    assert G.collect_variables({"a": "x", "b": "", "c": "y"}) == {"a": "x", "c": "y"}


def test_result_to_lines(profiles):
    from netadmin.core import run
    result = run(profiles["generic_openwrt"], "set_wifi",
                 variables={"ssid": "H", "wifi_password": "password1"}, dry_run=True)
    lines = G.result_to_lines(result)
    text = "\n".join(lines)
    assert "DRY-RUN" in text
    assert "ssid='H'" in text
    assert "Ket qua: OK" in text


def test_mask_secret_label(profiles):
    prof = profiles["generic_openwrt"]
    label = G.mask_secret_label(prof.variables["wifi_password"])
    assert "bat buoc" in label and "an" in label
