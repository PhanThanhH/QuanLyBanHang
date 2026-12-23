import pytest

from netadmin.core import network_interface as NI


def test_same_subnet_host_default():
    assert NI.same_subnet_host("192.168.1.1", 24) == "192.168.1.2"


def test_same_subnet_host_avoids_device():
    # device already sits on .2 -> helper must pick a different free host
    assert NI.same_subnet_host("192.168.1.2", 24, host_suffix=2) != "192.168.1.2"


def test_is_in_subnet():
    assert NI.is_in_subnet("192.168.1.50", "192.168.1.1", 24)
    assert not NI.is_in_subnet("192.168.2.50", "192.168.1.1", 24)


def test_assign_static_ip_dry_run_linux(monkeypatch):
    monkeypatch.setattr(NI.platform, "system", lambda: "Linux")
    monkeypatch.setattr(NI.shutil, "which", lambda name: "/sbin/ip")
    cmds = NI.assign_static_ip("eth0", "192.168.1.2", 24, dry_run=True)
    assert any("addr add 192.168.1.2/24 dev eth0" in c for c in cmds)
    # dry run must not execute anything -- ensure subprocess.run is never hit
    def _boom(*a, **k):
        raise AssertionError("subprocess.run called during dry-run")
    monkeypatch.setattr(NI.subprocess, "run", _boom)
    NI.assign_static_ip("eth0", "192.168.1.2", 24, dry_run=True)


def test_assign_static_ip_windows_netmask(monkeypatch):
    monkeypatch.setattr(NI.platform, "system", lambda: "Windows")
    cmds = NI.assign_static_ip("Ethernet", "192.168.1.2", 24, dry_run=True)
    assert any("255.255.255.0" in c for c in cmds)


def test_candidate_lan_filters_virtual(monkeypatch):
    fake = [
        NI.Interface(name="lo", is_loopback=True, is_up=True),
        NI.Interface(name="docker0", is_up=True),
        NI.Interface(name="eth0", is_up=True, ipv4=["192.168.1.2"]),
    ]
    monkeypatch.setattr(NI, "list_interfaces", lambda: fake)
    names = [i.name for i in NI.candidate_lan_interfaces()]
    assert names == ["eth0"]


def test_strip_telnet_negotiation():
    from netadmin.core.telnet_engine import TelnetClient, IAC, DO, WILL
    # IAC DO 1 ("hello") IAC WILL 3 -> payload "hello", replies generated
    data = bytes([IAC, DO, 1]) + b"hello" + bytes([IAC, WILL, 3])
    out = TelnetClient._strip_negotiation(data, None)
    assert out == b"hello"
