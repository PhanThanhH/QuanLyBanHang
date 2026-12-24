"""Live integration tests: spin up mock devices in-process and drive netadmin
against them with dry_run=False, exercising the real HTTP and Telnet IO paths
(not just rendering). No external hardware; HTTP test skips if requests absent.
"""

import json
import socket
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

import pytest

from netadmin.core import Credentials, load_profiles, run

PROFILE_DIR = Path(__file__).resolve().parent.parent / "profiles"


@pytest.fixture
def profiles():
    return load_profiles(PROFILE_DIR)


# --------------------------------------------------------------------------
# Mock HTTP device
# --------------------------------------------------------------------------
def _make_http_server():
    state = {"ssid": "FactoryDefault", "passphrase": "admin", "security": "wpa2-psk"}

    class Handler(BaseHTTPRequestHandler):
        def _send(self, code, body):
            data = json.dumps(body).encode()
            self.send_response(code)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)

        def do_GET(self):
            if self.path == "/api/v1/system/status":
                self._send(200, {"result": "ok", "wifi": state})
            else:
                self._send(404, {"result": "error"})

        def do_POST(self):
            n = int(self.headers.get("Content-Length", 0))
            payload = json.loads(self.rfile.read(n) or b"{}")
            if self.path == "/api/v1/wifi/2g":
                state.update({k: payload[k] for k in payload})
                self._send(200, {"result": "ok", "applied": state})
            else:
                self._send(404, {"result": "error"})

        def log_message(self, *a):
            pass

    srv = HTTPServer(("127.0.0.1", 0), Handler)
    return srv, state


def test_http_set_wifi_live(profiles):
    pytest.importorskip("requests")
    srv, state = _make_http_server()
    thread = threading.Thread(target=srv.serve_forever, daemon=True)
    thread.start()
    try:
        port = srv.server_address[1]
        result = run(
            profiles["generic_http_api"],
            "set_wifi",
            host=f"http://127.0.0.1:{port}",
            credentials=Credentials(username="admin", password="x"),
            variables={"ssid": "LiveSSID", "wifi_password": "livepass123"},
            dry_run=False,
        )
        assert result.ok, [s.error for s in result.steps]
        assert state["ssid"] == "LiveSSID"
        assert state["passphrase"] == "livepass123"
    finally:
        srv.shutdown()


# --------------------------------------------------------------------------
# Mock Telnet device
# --------------------------------------------------------------------------
IAC, WILL, DO, ECHO, SGA = 255, 251, 253, 1, 3


def _strip_iac(data: bytes) -> bytes:
    """Ignore inbound Telnet IAC sequences, as a real device does, so the
    client's option refusals are not mistaken for user input."""
    out = bytearray()
    i = 0
    while i < len(data):
        if data[i] == IAC and i + 2 < len(data):
            i += 3  # skip IAC + command + option
        elif data[i] == IAC and i + 1 < len(data) and data[i + 1] == IAC:
            out.append(IAC)
            i += 2
        else:
            out.append(data[i])
            i += 1
    return bytes(out)


def _telnet_server(state):
    srv = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    srv.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    srv.bind(("127.0.0.1", 0))
    srv.listen(1)

    def serve():
        try:
            conn, _ = srv.accept()
        except OSError:
            return
        with conn:
            buf = bytearray()

            def read_line():
                nonlocal buf
                while b"\n" not in buf:
                    data = conn.recv(256)
                    if not data:
                        return None
                    buf += _strip_iac(data)
                line, _, rest = bytes(buf).partition(b"\n")
                buf = bytearray(rest)
                return line.strip().decode(errors="replace")

            conn.sendall(bytes([IAC, WILL, ECHO, IAC, DO, SGA]))  # negotiation
            conn.sendall(b"login:")
            read_line()  # username
            conn.sendall(b"Password:")
            read_line()  # password
            conn.sendall(b"\r\n#")
            while True:
                cmd = read_line()
                if cmd is None:
                    break
                if not cmd:
                    continue
                if cmd.startswith("set wlan ssid"):
                    state["ssid"] = cmd.split("ssid", 1)[1].strip()
                    conn.sendall(b"ok\r\n#")
                elif cmd.startswith("set wlan key"):
                    state["key"] = cmd.split("key", 1)[1].strip()
                    conn.sendall(b"ok\r\n#")
                elif cmd == "save":
                    conn.sendall(b"done\r\n#")
                else:
                    conn.sendall(b"?\r\n#")

    thread = threading.Thread(target=serve, daemon=True)
    thread.start()
    return srv


def test_telnet_set_wifi_live(profiles):
    state = {"ssid": "old", "key": "old"}
    srv = _telnet_server(state)
    try:
        port = srv.getsockname()[1]
        result = run(
            profiles["legacy_telnet_ap"],
            "set_wifi",
            host="127.0.0.1",
            port=port,
            credentials=Credentials(username="admin", password="secret"),
            variables={"ssid": "LabAP", "wifi_password": "labpass2026"},
            dry_run=False,
        )
        assert result.ok, [s.error for s in result.steps]
        assert state["ssid"] == "LabAP"
        assert state["key"] == "labpass2026"
    finally:
        srv.close()
