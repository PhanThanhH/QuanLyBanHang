"""End-to-end dry-run tests: these exercise the full render path for every
transport without touching a real device or needing optional dependencies."""

from pathlib import Path

import pytest

from netadmin.core import load_profiles, run, Credentials
from netadmin.core.profile import MissingVariableError

PROFILE_DIR = Path(__file__).resolve().parent.parent / "profiles"


@pytest.fixture
def profiles():
    return load_profiles(PROFILE_DIR)


def test_ssh_set_wifi_dry_run_renders_commands(profiles):
    result = run(
        profiles["generic_openwrt"],
        "set_wifi",
        host="192.168.1.1",
        variables={"ssid": "MyHome", "wifi_password": "supersecret"},
        dry_run=True,
    )
    assert result.dry_run and result.transport == "ssh"
    joined = "\n".join(s.sent for s in result.steps)
    assert "ssid='MyHome'" in joined
    assert "key='supersecret'" in joined
    assert all(s.skipped for s in result.steps)


def test_http_set_wifi_dry_run_renders_body(profiles):
    result = run(
        profiles["generic_http_api"],
        "set_wifi",
        variables={"ssid": "Cafe", "wifi_password": "hunter2hunter"},
        dry_run=True,
    )
    assert result.transport == "http"
    sent = result.steps[0].sent
    assert "POST" in sent and "Cafe" in sent


def test_telnet_dry_run(profiles):
    result = run(
        profiles["legacy_telnet_ap"],
        "set_wifi",
        host="10.0.0.1",
        variables={"ssid": "Lab", "wifi_password": "labpass12"},
        dry_run=True,
    )
    assert result.transport == "telnet"
    assert any("Lab" in s.sent for s in result.steps)


def test_missing_required_variable_is_rejected(profiles):
    with pytest.raises(MissingVariableError):
        run(profiles["generic_openwrt"], "set_wifi", variables={"ssid": "X"}, dry_run=True)


def test_get_status_does_not_require_unused_variables(profiles):
    # get_status references no {ssid}/{wifi_password}; it must run without them.
    result = run(profiles["generic_http_api"], "get_status", dry_run=True)
    assert result.transport == "http"
    assert "GET" in result.steps[0].sent


def test_operation_referenced_variables(profiles):
    op = profiles["generic_http_api"].operation("set_wifi")
    assert op.referenced_variables() == {"ssid", "wifi_password"}
    assert profiles["generic_http_api"].operation("get_status").referenced_variables() == set()


def test_openwrt_has_admin_operations(profiles):
    ops = set(profiles["generic_openwrt"].operations)
    assert {"set_channel", "toggle_band", "hide_ssid", "set_mac_filter",
            "set_lan_ip", "toggle_dhcp", "add_port_forward"} <= ops


def test_set_channel_dry_run(profiles):
    result = run(profiles["generic_openwrt"], "set_channel",
                 variables={"channel": "11", "radio": "radio0"}, dry_run=True)
    joined = "\n".join(s.sent for s in result.steps)
    assert "wireless.radio0.channel='11'" in joined


def test_port_forward_dry_run(profiles):
    result = run(profiles["generic_openwrt"], "add_port_forward",
                 variables={"pf_ext_port": "8080", "pf_dest_ip": "192.168.1.50",
                            "pf_dest_port": "80"}, dry_run=True)
    joined = "\n".join(s.sent for s in result.steps)
    assert "src_dport='8080'" in joined and "dest_ip='192.168.1.50'" in joined
    assert "dest_port='80'" in joined


def test_toggle_band_rejects_bad_choice(profiles):
    from netadmin.core.profile import ProfileError
    with pytest.raises(ProfileError):
        run(profiles["generic_openwrt"], "toggle_band",
            variables={"radio_disabled": "yes"}, dry_run=True)


def test_toggle_band_accepts_valid_choice(profiles):
    result = run(profiles["generic_openwrt"], "toggle_band",
                 variables={"radio_disabled": "1", "radio": "radio1"}, dry_run=True)
    assert "wireless.radio1.disabled='1'" in "\n".join(s.sent for s in result.steps)


def test_short_password_rejected(profiles):
    from netadmin.core.profile import ProfileError
    with pytest.raises(ProfileError):
        run(
            profiles["generic_openwrt"],
            "set_wifi",
            variables={"ssid": "X", "wifi_password": "short"},
            dry_run=True,
        )
