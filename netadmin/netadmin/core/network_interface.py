"""LAN interface discovery and static IP helpers.

This module is deliberately conservative: anything that mutates the host's
network configuration (assigning a static IP) is isolated in one function,
clearly logged, and never runs during discovery. Pure helpers (subnet maths,
parsing) have no side effects and are fully unit-tested.

Optional dependency: ``psutil`` gives richer, cross-platform interface data. If
it is not installed we fall back to parsing system tools (``ip`` on Linux).
"""

from __future__ import annotations

import ipaddress
import platform
import re
import shutil
import subprocess
from dataclasses import dataclass, field
from typing import List, Optional

try:  # optional, nicer discovery when present
    import psutil  # type: ignore
except Exception:  # pragma: no cover - import guard
    psutil = None


@dataclass
class Interface:
    name: str
    ipv4: List[str] = field(default_factory=list)
    mac: Optional[str] = None
    is_up: bool = False
    is_loopback: bool = False


# ---------------------------------------------------------------------------
# Pure helpers (no side effects) -- fully testable without hardware
# ---------------------------------------------------------------------------
def same_subnet_host(device_ip: str, prefix: int = 24, host_suffix: int = 2) -> str:
    """Return an IP on the same subnet as *device_ip*, suitable for the PC.

    e.g. device 192.168.1.1/24 -> 192.168.1.2 . If the chosen suffix collides
    with the device, the next free host is used.
    """
    net = ipaddress.ip_network(f"{device_ip}/{prefix}", strict=False)
    device = ipaddress.ip_address(device_ip)
    candidate = net.network_address + host_suffix
    hosts = list(net.hosts())
    if candidate == device or candidate not in hosts:
        for h in hosts:
            if h != device:
                return str(h)
        raise ValueError(f"No free host address in {net}")
    return str(candidate)


def is_in_subnet(ip: str, device_ip: str, prefix: int = 24) -> bool:
    net = ipaddress.ip_network(f"{device_ip}/{prefix}", strict=False)
    return ipaddress.ip_address(ip) in net


# ---------------------------------------------------------------------------
# Discovery
# ---------------------------------------------------------------------------
def list_interfaces() -> List[Interface]:
    if psutil is not None:
        return _list_interfaces_psutil()
    linux = _list_interfaces_linux()
    if linux:
        return linux
    # Last resort: read sysfs directly (works in most containers without `ip`).
    return _list_interfaces_sysfs()


def _list_interfaces_psutil() -> List[Interface]:
    import socket

    result: List[Interface] = []
    stats = psutil.net_if_stats()
    addrs = psutil.net_if_addrs()
    for name, addr_list in addrs.items():
        iface = Interface(name=name)
        st = stats.get(name)
        if st is not None:
            iface.is_up = bool(st.isup)
        for a in addr_list:
            if a.family == socket.AF_INET:
                iface.ipv4.append(a.address)
            elif getattr(a, "family", None) == getattr(psutil, "AF_LINK", None):
                iface.mac = a.address
        iface.is_loopback = name.startswith("lo")
        result.append(iface)
    return result


def _list_interfaces_linux() -> List[Interface]:
    ip_bin = shutil.which("ip")
    if not ip_bin:
        return []
    out = subprocess.run(
        [ip_bin, "-o", "addr"], capture_output=True, text=True, check=False
    ).stdout
    interfaces: dict[str, Interface] = {}
    for line in out.splitlines():
        # e.g. "2: eth0    inet 192.168.1.2/24 brd ... scope global eth0"
        m = re.match(r"\d+:\s+(\S+)\s+inet\s+(\d+\.\d+\.\d+\.\d+)", line)
        if m:
            name, addr = m.group(1), m.group(2)
            iface = interfaces.setdefault(name, Interface(name=name, is_up=True))
            iface.ipv4.append(addr)
            iface.is_loopback = name == "lo"
    return list(interfaces.values())


def _list_interfaces_sysfs() -> List[Interface]:
    from pathlib import Path

    base = Path("/sys/class/net")
    if not base.is_dir():
        return []
    result: List[Interface] = []
    for entry in sorted(base.iterdir()):
        name = entry.name
        mac = None
        is_up = False
        try:
            mac = (entry / "address").read_text().strip() or None
        except OSError:
            pass
        try:
            is_up = (entry / "operstate").read_text().strip() == "up"
        except OSError:
            pass
        result.append(
            Interface(name=name, mac=mac, is_up=is_up, is_loopback=name == "lo")
        )
    return result


def candidate_lan_interfaces() -> List[Interface]:
    """Interfaces that look like a wired LAN port suitable for a directly
    connected device (up, not loopback, not obviously virtual)."""
    skip = ("lo", "docker", "veth", "br-", "virbr", "tun", "tap", "wg")
    out = []
    for iface in list_interfaces():
        if iface.is_loopback:
            continue
        if any(iface.name.startswith(p) for p in skip):
            continue
        out.append(iface)
    return out


# ---------------------------------------------------------------------------
# Mutation (clearly isolated; honours dry_run)
# ---------------------------------------------------------------------------
def assign_static_ip(
    interface: str,
    ip: str,
    prefix: int = 24,
    *,
    dry_run: bool = True,
) -> List[str]:
    """Assign a static IPv4 address to *interface*.

    Returns the list of commands that were (or would be) executed. With
    ``dry_run=True`` (the default) nothing is changed -- the caller must opt in
    to a real change. Requires appropriate privileges on the host.
    """
    system = platform.system()
    if system == "Linux":
        ip_bin = shutil.which("ip") or "ip"
        cmds = [
            [ip_bin, "addr", "add", f"{ip}/{prefix}", "dev", interface],
            [ip_bin, "link", "set", interface, "up"],
        ]
    elif system == "Windows":  # pragma: no cover - platform specific
        mask = str(ipaddress.ip_network(f"0.0.0.0/{prefix}").netmask)
        cmds = [
            [
                "netsh", "interface", "ip", "set", "address",
                f"name={interface}", "static", ip, mask,
            ]
        ]
    elif system == "Darwin":  # pragma: no cover - platform specific
        mask = str(ipaddress.ip_network(f"0.0.0.0/{prefix}").netmask)
        cmds = [["ifconfig", interface, "inet", ip, "netmask", mask]]
    else:  # pragma: no cover
        raise NotImplementedError(f"Static IP not implemented for {system!r}")

    rendered = [" ".join(c) for c in cmds]
    if dry_run:
        return rendered
    for cmd in cmds:  # pragma: no cover - needs privileges + real NIC
        subprocess.run(cmd, check=True)
    return rendered


# ---------------------------------------------------------------------------
# Reachability
# ---------------------------------------------------------------------------
def ping(host: str, count: int = 2, timeout_s: int = 2) -> bool:
    ping_bin = shutil.which("ping")
    if not ping_bin:
        return False
    if platform.system() == "Windows":  # pragma: no cover
        cmd = [ping_bin, "-n", str(count), "-w", str(timeout_s * 1000), host]
    else:
        cmd = [ping_bin, "-c", str(count), "-W", str(timeout_s), host]
    return subprocess.run(cmd, capture_output=True, check=False).returncode == 0
