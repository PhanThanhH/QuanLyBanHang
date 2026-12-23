"""SSH transport engine (paramiko-based).

Connects to a device you administer, runs an ordered list of commands rendered
from a profile operation, and collects output. Credentials are supplied by the
caller -- never embedded in profiles.
"""

from __future__ import annotations

from typing import Any, Dict, List, Optional

from .profile import Operation, Profile, render_template
from .result import OperationResult, StepResult

try:
    import paramiko  # type: ignore
except Exception:  # pragma: no cover - import guard
    paramiko = None


class SSHEngine:
    def __init__(
        self,
        host: str,
        *,
        port: int = 22,
        username: str = "",
        password: Optional[str] = None,
        key_filename: Optional[str] = None,
        timeout: float = 10.0,
    ) -> None:
        self.host = host
        self.port = port
        self.username = username
        self.password = password
        self.key_filename = key_filename
        self.timeout = timeout
        self._client = None

    def __enter__(self) -> "SSHEngine":
        self.connect()
        return self

    def __exit__(self, *exc) -> None:
        self.close()

    def connect(self) -> None:
        if paramiko is None:  # pragma: no cover - needs dependency
            raise RuntimeError("paramiko is not installed; `pip install paramiko`")
        client = paramiko.SSHClient()
        client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
        client.connect(
            self.host,
            port=self.port,
            username=self.username,
            password=self.password,
            key_filename=self.key_filename,
            timeout=self.timeout,
            allow_agent=True,
            look_for_keys=self.key_filename is None,
        )
        self._client = client

    def close(self) -> None:
        if self._client is not None:
            self._client.close()
            self._client = None

    def run_command(self, command: str) -> str:  # pragma: no cover - needs device
        if self._client is None:
            raise RuntimeError("Not connected")
        stdin, stdout, stderr = self._client.exec_command(command, timeout=self.timeout)
        out = stdout.read().decode("utf-8", "replace")
        err = stderr.read().decode("utf-8", "replace")
        return out + (("\n" + err) if err.strip() else "")


def run_operation(
    profile: Profile,
    operation: Operation,
    variables: Dict[str, Any],
    *,
    host: str,
    port: int = 22,
    username: str = "",
    password: Optional[str] = None,
    key_filename: Optional[str] = None,
    dry_run: bool = True,
) -> OperationResult:
    """Render and run an operation over SSH.

    With ``dry_run=True`` the commands are rendered and returned but never sent
    to the device -- use this to review exactly what would run.
    """
    commands = _render_commands(operation, variables)
    result = OperationResult(
        profile_id=profile.id,
        operation=operation.name,
        transport="ssh",
        host=host,
        dry_run=dry_run,
    )

    if dry_run:
        for step, cmd in commands:
            result.steps.append(
                StepResult(description=step.description, sent=cmd, skipped=True)
            )
        return result

    with SSHEngine(  # pragma: no cover - needs real device
        host, port=port, username=username, password=password, key_filename=key_filename
    ) as engine:
        for step, cmd in commands:
            try:
                out = engine.run_command(cmd)
                ok = step.expect is None or step.expect in out
                result.steps.append(
                    StepResult(
                        description=step.description,
                        sent=cmd,
                        output=out,
                        ok=ok,
                        error=None if ok else f"expected {step.expect!r} in output",
                    )
                )
            except Exception as exc:
                result.steps.append(
                    StepResult(
                        description=step.description, sent=cmd, ok=False, error=str(exc)
                    )
                )
                break
    return result


def _render_commands(operation: Operation, variables: Dict[str, Any]):
    rendered: List = []
    for step in operation.steps:
        rendered.append((step, render_template(step.command or "", variables)))
    return rendered
