"""Telnet transport engine.

Python 3.13 removed ``telnetlib`` from the stdlib, so this module ships a small,
self-contained Telnet client that handles the minimum IAC option negotiation
(refusing all options) needed to talk to typical embedded device CLIs.

Telnet is unencrypted; prefer SSH where the device supports it. This engine
exists for legacy gear that only exposes a Telnet management CLI on the LAN.
"""

from __future__ import annotations

import socket
import time
from typing import Any, Dict, List, Optional

from .profile import Operation, Profile, render_template
from .result import OperationResult, StepResult

# Telnet protocol bytes
IAC = 255   # Interpret As Command
DONT = 254
DO = 253
WONT = 252
WILL = 251
SB = 250    # subnegotiation begin
SE = 240    # subnegotiation end


class TelnetClient:
    """Minimal line-oriented Telnet client."""

    def __init__(self, host: str, port: int = 23, timeout: float = 10.0) -> None:
        self.host = host
        self.port = port
        self.timeout = timeout
        self._sock: Optional[socket.socket] = None
        self._buf = b""

    def __enter__(self) -> "TelnetClient":
        self.connect()
        return self

    def __exit__(self, *exc) -> None:
        self.close()

    def connect(self) -> None:  # pragma: no cover - needs device
        self._sock = socket.create_connection((self.host, self.port), self.timeout)
        self._sock.settimeout(self.timeout)

    def close(self) -> None:
        if self._sock is not None:
            try:
                self._sock.close()
            finally:
                self._sock = None

    # -- IAC handling ----------------------------------------------------
    @staticmethod
    def _strip_negotiation(data: bytes, sock: Optional[socket.socket]) -> bytes:
        """Remove Telnet IAC sequences from *data*, refusing every option.

        Pure byte-processing is unit-tested; the socket is only used to send
        refusals when present.
        """
        out = bytearray()
        i = 0
        replies = bytearray()
        while i < len(data):
            b = data[i]
            if b != IAC:
                out.append(b)
                i += 1
                continue
            if i + 1 >= len(data):
                break
            cmd = data[i + 1]
            if cmd == IAC:  # escaped 0xFF
                out.append(IAC)
                i += 2
            elif cmd in (DO, DONT, WILL, WONT):
                if i + 2 >= len(data):
                    break
                opt = data[i + 2]
                # Refuse everything: answer DO/DONT->WONT, WILL/WONT->DONT
                if cmd == DO:
                    replies += bytes([IAC, WONT, opt])
                elif cmd == WILL:
                    replies += bytes([IAC, DONT, opt])
                i += 3
            elif cmd == SB:
                # skip until IAC SE
                j = i + 2
                while j + 1 < len(data) and not (data[j] == IAC and data[j + 1] == SE):
                    j += 1
                i = j + 2
            else:
                i += 2
        if replies and sock is not None:  # pragma: no cover - needs device
            sock.sendall(bytes(replies))
        return bytes(out)

    # -- IO --------------------------------------------------------------
    def read_until(self, marker: str, timeout: Optional[float] = None) -> str:  # pragma: no cover - needs device
        """Read until *marker* appears, returning everything up to and including
        it. On timeout, return whatever has been read so far (never fabricate
        the marker) and keep nothing buffered."""
        marker_b = marker.encode()
        deadline = time.time() + (timeout or self.timeout)
        while marker_b not in self._buf:
            remaining = deadline - time.time()
            if remaining <= 0:
                break
            self._sock.settimeout(remaining)
            try:
                chunk = self._sock.recv(4096)
            except socket.timeout:
                break
            if not chunk:
                break
            self._buf += self._strip_negotiation(chunk, self._sock)
        idx = self._buf.find(marker_b)
        if idx == -1:
            out, self._buf = self._buf, b""
            return out.decode("utf-8", "replace")
        end = idx + len(marker_b)
        out, self._buf = self._buf[:end], self._buf[end:]
        return out.decode("utf-8", "replace")

    def send_line(self, line: str) -> None:  # pragma: no cover - needs device
        self._sock.sendall(line.encode() + b"\r\n")


def login(
    client: TelnetClient,
    username: str,
    password: str,
    *,
    login_prompt: str = "login:",
    password_prompt: str = "Password:",
    shell_prompt: str = "#",
) -> str:  # pragma: no cover - needs device
    banner = client.read_until(login_prompt)
    client.send_line(username)
    banner += client.read_until(password_prompt)
    client.send_line(password)
    banner += client.read_until(shell_prompt)
    return banner


def run_operation(
    profile: Profile,
    operation: Operation,
    variables: Dict[str, Any],
    *,
    host: str,
    port: int = 23,
    username: str = "",
    password: str = "",
    shell_prompt: str = "#",
    dry_run: bool = True,
) -> OperationResult:
    commands = [(s, render_template(s.command or "", variables)) for s in operation.steps]
    result = OperationResult(
        profile_id=profile.id,
        operation=operation.name,
        transport="telnet",
        host=host,
        dry_run=dry_run,
    )

    if dry_run:
        for step, cmd in commands:
            result.steps.append(
                StepResult(description=step.description, sent=cmd, skipped=True)
            )
        return result

    with TelnetClient(host, port=port) as client:  # pragma: no cover - needs device
        login_prompt = profile.connection.get("login_prompt", "login:")
        password_prompt = profile.connection.get("password_prompt", "Password:")
        shell_prompt = profile.connection.get("prompt", shell_prompt)
        login(
            client,
            username,
            password,
            login_prompt=login_prompt,
            password_prompt=password_prompt,
            shell_prompt=shell_prompt,
        )
        for step, cmd in commands:
            try:
                client.send_line(cmd)
                out = client.read_until(shell_prompt)
                ok = step.expect is None or step.expect in out
                result.steps.append(
                    StepResult(
                        description=step.description, sent=cmd, output=out, ok=ok,
                        error=None if ok else f"expected {step.expect!r} in output",
                    )
                )
            except Exception as exc:
                result.steps.append(
                    StepResult(description=step.description, sent=cmd, ok=False, error=str(exc))
                )
                break
    return result
