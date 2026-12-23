"""HTTP/REST transport engine.

For devices that expose a management REST API over the LAN. Rendered endpoint
paths and JSON bodies come from the profile; credentials come from the caller.
"""

from __future__ import annotations

import json as _json
from typing import Any, Dict, Optional

from .profile import Operation, Profile, render_template
from .result import OperationResult, StepResult

try:
    import requests  # type: ignore
except Exception:  # pragma: no cover - import guard
    requests = None


def _render_json(value: Any, variables: Dict[str, Any]) -> Any:
    """Recursively render {placeholders} inside a JSON-ish structure."""
    if isinstance(value, str):
        return render_template(value, variables)
    if isinstance(value, list):
        return [_render_json(v, variables) for v in value]
    if isinstance(value, dict):
        return {k: _render_json(v, variables) for k, v in value.items()}
    return value


def run_operation(
    profile: Profile,
    operation: Operation,
    variables: Dict[str, Any],
    *,
    base_url: Optional[str] = None,
    username: Optional[str] = None,
    password: Optional[str] = None,
    verify_tls: bool = True,
    timeout: float = 10.0,
    dry_run: bool = True,
) -> OperationResult:
    base_url = base_url or profile.connection.get("base_url", "")
    base_url = render_template(base_url, variables) if "{" in base_url else base_url

    steps_rendered = []
    for step in operation.steps:
        path = render_template(step.path or "", variables)
        body = _render_json(step.json, variables) if step.json is not None else None
        steps_rendered.append((step, step.method.upper(), path, body))

    result = OperationResult(
        profile_id=profile.id,
        operation=operation.name,
        transport="http",
        host=base_url,
        dry_run=dry_run,
    )

    if dry_run:
        for step, method, path, body in steps_rendered:
            sent = f"{method} {base_url}{path}"
            if body is not None:
                sent += " " + _json.dumps(body)
            result.steps.append(
                StepResult(description=step.description, sent=sent, skipped=True)
            )
        return result

    if requests is None:  # pragma: no cover - needs dependency
        raise RuntimeError("requests is not installed; `pip install requests`")

    auth = (username, password) if username else None
    session = requests.Session()  # pragma: no cover - needs device
    for step, method, path, body in steps_rendered:  # pragma: no cover - needs device
        url = f"{base_url}{path}"
        try:
            resp = session.request(
                method, url, json=body, auth=auth, verify=verify_tls, timeout=timeout
            )
            text = resp.text
            ok = resp.ok and (step.expect is None or step.expect in text)
            result.steps.append(
                StepResult(
                    description=step.description,
                    sent=f"{method} {url}",
                    output=text[:2000],
                    ok=ok,
                    error=None if ok else f"HTTP {resp.status_code}",
                )
            )
            if not ok:
                break
        except Exception as exc:
            result.steps.append(
                StepResult(description=step.description, sent=f"{method} {url}", ok=False, error=str(exc))
            )
            break
    return result
