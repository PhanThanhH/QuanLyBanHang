"""High-level orchestration: pick the transport for a profile and run an
operation, with a uniform result and first-class dry-run support."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Dict, Optional

from . import http_api, ssh_engine, telnet_engine
from .profile import Profile
from .result import OperationResult


@dataclass
class Credentials:
    username: str = ""
    password: Optional[str] = None
    key_filename: Optional[str] = None


def run(
    profile: Profile,
    operation_name: str,
    *,
    host: Optional[str] = None,
    port: Optional[int] = None,
    credentials: Optional[Credentials] = None,
    variables: Optional[Dict[str, Any]] = None,
    dry_run: bool = True,
) -> OperationResult:
    """Run *operation_name* from *profile* against *host*.

    ``host`` falls back to the profile's connection default. Variables are
    validated against the profile's declared spec before anything is rendered.
    """
    creds = credentials or Credentials()
    supplied = variables or {}
    operation = profile.operation(operation_name)
    resolved = profile.resolve_variables(supplied, operation)

    conn = profile.connection
    host = host or conn.get("host") or conn.get("base_url", "")

    if profile.transport == "ssh":
        return ssh_engine.run_operation(
            profile, operation, resolved,
            host=host,
            port=int(port if port is not None else conn.get("port", 22)),
            username=creds.username or conn.get("username", ""),
            password=creds.password,
            key_filename=creds.key_filename,
            dry_run=dry_run,
        )
    if profile.transport == "telnet":
        return telnet_engine.run_operation(
            profile, operation, resolved,
            host=host,
            port=int(port if port is not None else conn.get("port", 23)),
            username=creds.username or conn.get("username", ""),
            password=creds.password or "",
            dry_run=dry_run,
        )
    if profile.transport == "http":
        return http_api.run_operation(
            profile, operation, resolved,
            base_url=host,
            username=creds.username or conn.get("username"),
            password=creds.password,
            verify_tls=bool(conn.get("verify_tls", True)),
            dry_run=dry_run,
        )
    raise ValueError(f"Unknown transport {profile.transport!r}")
