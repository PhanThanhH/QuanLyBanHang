"""Pure (Tk-free) helpers for the GUI, so the logic is unit-testable without a
display or the tkinter package installed."""

from __future__ import annotations

from typing import Dict, List, Optional, Tuple

from .core.profile import Operation, Profile, VariableSpec
from .core.result import OperationResult


def ordered_variable_fields(
    profile: Profile, operation: Optional[Operation] = None
) -> List[VariableSpec]:
    """Variable specs to show as input fields, required ones first.

    If *operation* is given, only variables that operation references are
    returned (so the form matches the chosen action).
    """
    specs = list(profile.variables.values())
    if operation is not None:
        used = operation.referenced_variables()
        specs = [s for s in specs if s.name in used]
    specs.sort(key=lambda s: (not s.required, s.name))
    return specs


def parse_port(text: str) -> Optional[int]:
    """Parse a port field; empty -> None (use profile default). Raises
    ValueError on non-numeric / out-of-range input."""
    text = (text or "").strip()
    if not text:
        return None
    port = int(text)
    if not (1 <= port <= 65535):
        raise ValueError("Port must be between 1 and 65535")
    return port


def collect_variables(raw: Dict[str, str]) -> Dict[str, str]:
    """Drop blank fields so profile defaults can apply."""
    return {k: v for k, v in raw.items() if v != ""}


def result_to_lines(result: OperationResult) -> List[str]:
    """Render an OperationResult as display lines for the output pane."""
    mode = "APPLY" if not result.dry_run else "DRY-RUN (khong gui gi xuong thiet bi)"
    lines = [
        f"== {result.profile_id} / {result.operation} via {result.transport} "
        f"-> {result.host} [{mode}] ==",
        "",
    ]
    for i, step in enumerate(result.steps, 1):
        mark = "·" if step.skipped else ("OK" if step.ok else "X")
        label = f" {step.description}" if step.description else ""
        lines.append(f"[{mark}] {i}.{label}")
        lines.append(f"      {step.sent}")
        if step.output.strip():
            for out_line in step.output.strip().splitlines()[:8]:
                lines.append(f"        | {out_line}")
        if step.error:
            lines.append(f"      loi: {step.error}")
    lines.append("")
    lines.append(f"Ket qua: {'OK' if result.ok else 'THAT BAI'}")
    return lines


def mask_secret_label(spec: VariableSpec) -> str:
    """Field label, flagging required and secret inputs."""
    tag = []
    if spec.required:
        tag.append("bat buoc")
    if spec.secret:
        tag.append("an")
    suffix = f"  ({', '.join(tag)})" if tag else ""
    desc = f" — {spec.description}" if spec.description else ""
    return f"{spec.name}{suffix}{desc}"
