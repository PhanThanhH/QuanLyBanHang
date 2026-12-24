"""Command-line interface for netadmin.

Examples
--------
List detected LAN interfaces::

    python -m netadmin interfaces

List available device profiles::

    python -m netadmin profiles

Preview (dry-run) what an operation would send -- nothing touches the device::

    python -m netadmin run --profile generic_openwrt --op set_wifi \
        --host 192.168.1.1 --var ssid=Home --var wifi_password=supersecret

Actually apply it (prompts for the password; add --yes to skip confirmation)::

    python -m netadmin run --profile generic_openwrt --op set_wifi \
        --host 192.168.1.1 --user root --var ssid=Home --var wifi_password=... --apply
"""

from __future__ import annotations

import argparse
import getpass
import sys
from pathlib import Path
from typing import Dict, List

from .core import Credentials, load_profiles, run
from .core.network_interface import (
    assign_static_ip,
    candidate_lan_interfaces,
    list_interfaces,
    same_subnet_host,
)
from .paths import default_profile_dir

DEFAULT_PROFILE_DIR = default_profile_dir()


def _parse_vars(pairs: List[str]) -> Dict[str, str]:
    out: Dict[str, str] = {}
    for pair in pairs or []:
        if "=" not in pair:
            raise SystemExit(f"--var expects name=value, got {pair!r}")
        key, _, value = pair.partition("=")
        out[key.strip()] = value
    return out


def cmd_interfaces(args) -> int:
    ifaces = candidate_lan_interfaces() if args.lan_only else list_interfaces()
    if not ifaces:
        print("No interfaces detected.")
        return 0
    for iface in ifaces:
        state = "up" if iface.is_up else "down"
        ips = ", ".join(iface.ipv4) or "-"
        mac = iface.mac or "-"
        print(f"{iface.name:<16} {state:<5} ip={ips:<32} mac={mac}")
    return 0


def cmd_static_ip(args) -> int:
    ip = args.ip or same_subnet_host(args.device_ip, args.prefix)
    cmds = assign_static_ip(args.interface, ip, args.prefix, dry_run=not args.apply)
    action = "Executing" if args.apply else "Would run (dry-run)"
    print(f"{action}: assign {ip}/{args.prefix} to {args.interface}")
    for c in cmds:
        print(f"  $ {c}")
    if not args.apply:
        print("\nAdd --apply to perform the change (needs admin/root privileges).")
    return 0


def cmd_profiles(args) -> int:
    profiles = load_profiles(args.profile_dir)
    if not profiles:
        print(f"No profiles found in {args.profile_dir}")
        return 0
    for pid, profile in profiles.items():
        print(f"{pid}  [{profile.transport}]  {profile.name}")
        if args.verbose:
            if profile.description:
                print(f"    {profile.description}")
            for op_name, op in profile.operations.items():
                print(f"    - {op_name}: {op.description}")
    return 0


def cmd_run(args) -> int:
    profiles = load_profiles(args.profile_dir)
    if args.profile not in profiles:
        print(f"Unknown profile {args.profile!r}. Available: {', '.join(profiles)}")
        return 2
    profile = profiles[args.profile]

    apply = args.apply
    password = None
    if apply:
        password = args.password
        if password is None and profile.transport in ("ssh", "telnet", "http"):
            try:
                password = getpass.getpass(f"Password for {args.user or 'device'}: ")
            except (EOFError, KeyboardInterrupt):
                print("\nAborted.")
                return 1

    creds = Credentials(username=args.user or "", password=password)
    try:
        result = run(
            profile,
            args.op,
            host=args.host,
            port=args.port,
            credentials=creds,
            variables=_parse_vars(args.var),
            dry_run=not apply,
        )
    except Exception as exc:
        print(f"Error: {exc}")
        return 2

    mode = "APPLY" if apply else "DRY-RUN (nothing sent)"
    print(f"== {profile.id} / {result.operation} via {result.transport} -> "
          f"{result.host} [{mode}] ==")
    for i, step in enumerate(result.steps, 1):
        status = "·" if step.skipped else ("✓" if step.ok else "✗")
        label = f" {step.description}" if step.description else ""
        print(f"{status} [{i}]{label}")
        print(f"    {step.sent}")
        if step.output.strip():
            for line in step.output.strip().splitlines()[:8]:
                print(f"      | {line}")
        if step.error:
            print(f"    error: {step.error}")
    if not apply:
        print("\nReview the above. Re-run with --apply to send to the device.")
    print(f"\nResult: {'OK' if result.ok else 'FAILED'}")
    return 0 if result.ok else 1


def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(prog="netadmin", description=__doc__.split("\n")[0])
    p.add_argument(
        "--profile-dir", type=Path, default=DEFAULT_PROFILE_DIR,
        help="Directory containing *.json device profiles",
    )
    sub = p.add_subparsers(dest="command", required=True)

    pi = sub.add_parser("interfaces", help="List network interfaces")
    pi.add_argument("--lan-only", action="store_true", help="Only wired LAN-like ports")
    pi.set_defaults(func=cmd_interfaces)

    ps = sub.add_parser("static-ip", help="Assign a same-subnet static IP to a NIC")
    ps.add_argument("interface")
    ps.add_argument("device_ip", help="The device's IP, e.g. 192.168.1.1")
    ps.add_argument("--ip", help="Explicit IP to assign (default: auto same-subnet)")
    ps.add_argument("--prefix", type=int, default=24)
    ps.add_argument("--apply", action="store_true", help="Actually change the NIC")
    ps.set_defaults(func=cmd_static_ip)

    pp = sub.add_parser("profiles", help="List device profiles")
    pp.add_argument("-v", "--verbose", action="store_true")
    pp.set_defaults(func=cmd_profiles)

    pr = sub.add_parser("run", help="Run an operation from a profile")
    pr.add_argument("--profile", required=True)
    pr.add_argument("--op", required=True, help="Operation name from the profile")
    pr.add_argument("--host", help="Device host/IP (overrides profile default)")
    pr.add_argument("--port", type=int, help="Device port (overrides profile default)")
    pr.add_argument("--user", help="Login username")
    pr.add_argument("--password", help="Login password (omit to be prompted)")
    pr.add_argument("--var", action="append", default=[], help="name=value (repeatable)")
    pr.add_argument("--apply", action="store_true", help="Send to device (default: dry-run)")
    pr.set_defaults(func=cmd_run)
    return p


def main(argv=None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    return args.func(args)


if __name__ == "__main__":
    sys.exit(main())
