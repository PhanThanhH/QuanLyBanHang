import json
from pathlib import Path

import pytest

from netadmin.core import profile as P

PROFILE_DIR = Path(__file__).resolve().parent.parent / "profiles"


def test_render_template_basic():
    assert P.render_template("ssid={ssid}", {"ssid": "Home"}) == "ssid=Home"


def test_render_template_missing_raises():
    with pytest.raises(P.MissingVariableError):
        P.render_template("key={wifi_password}", {})


def test_render_template_rejects_attribute_access():
    with pytest.raises(P.MissingVariableError):
        P.render_template("{os.system}", {"os": object()})


def test_variable_spec_required():
    spec = P.VariableSpec(name="ssid", required=True)
    with pytest.raises(P.MissingVariableError):
        spec.validate(None)
    spec.validate("ok")  # no raise


def test_variable_spec_min_length():
    spec = P.VariableSpec(name="pw", min_length=8)
    with pytest.raises(P.ProfileError):
        spec.validate("short")
    spec.validate("longenough")


def test_variable_spec_choices():
    spec = P.VariableSpec(name="band", choices=["2g", "5g"])
    with pytest.raises(P.ProfileError):
        spec.validate("6g")
    spec.validate("5g")


def test_from_dict_rejects_bad_transport():
    with pytest.raises(P.ProfileError):
        P.Profile.from_dict({"id": "x", "name": "X", "transport": "carrier-pigeon"})


def test_from_dict_rejects_empty_operation():
    raw = {
        "id": "x", "name": "X", "transport": "ssh",
        "operations": {"noop": {"steps": []}},
    }
    with pytest.raises(P.ProfileError):
        P.Profile.from_dict(raw)


def test_ssh_step_requires_command():
    raw = {
        "id": "x", "name": "X", "transport": "ssh",
        "operations": {"op": {"steps": [{"method": "GET"}]}},
    }
    with pytest.raises(P.ProfileError):
        P.Profile.from_dict(raw)


def test_http_step_requires_method_and_path():
    raw = {
        "id": "x", "name": "X", "transport": "http",
        "operations": {"op": {"steps": [{"command": "ls"}]}},
    }
    with pytest.raises(P.ProfileError):
        P.Profile.from_dict(raw)


def test_resolve_variables_applies_defaults_and_validates():
    raw = {
        "id": "x", "name": "X", "transport": "ssh",
        "variables": {
            "ssid": {"required": True},
            "idx": {"default": "0"},
        },
        "operations": {"op": {"steps": [{"command": "echo {ssid} {idx}"}]}},
    }
    prof = P.Profile.from_dict(raw)
    resolved = prof.resolve_variables({"ssid": "Home"})
    assert resolved == {"ssid": "Home", "idx": "0"}

    with pytest.raises(P.MissingVariableError):
        prof.resolve_variables({})


def test_operation_lookup_unknown():
    raw = {"id": "x", "name": "X", "transport": "ssh",
           "operations": {"op": {"steps": [{"command": "ls"}]}}}
    prof = P.Profile.from_dict(raw)
    with pytest.raises(P.ProfileError):
        prof.operation("does_not_exist")


# -- the shipped profiles must all be valid and loadable --------------------
def test_shipped_profiles_load():
    profiles = P.load_profiles(PROFILE_DIR)
    assert profiles, "no profiles shipped"
    for pid, prof in profiles.items():
        assert prof.id == pid
        assert prof.operations, f"{pid} has no operations"


def test_no_credentials_hardcoded_in_profiles():
    """Profiles may carry a default username but must never ship a password."""
    for file in PROFILE_DIR.glob("*.json"):
        raw = json.loads(file.read_text())
        conn = raw.get("connection", {})
        assert "password" not in conn, f"{file} ships a password"
