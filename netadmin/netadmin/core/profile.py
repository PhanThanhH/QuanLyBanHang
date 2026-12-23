"""Device profile loading, validation and command templating.

A *profile* is a plain JSON file describing one device family: how to reach it
(transport + connection defaults), which variables an operation needs, and the
ordered steps that make up each named operation.

Adding support for a new device is purely additive: drop a new ``*.json`` file
into the ``profiles/`` directory. No Python changes required.
"""

from __future__ import annotations

import json
import string
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Dict, List, Optional

VALID_TRANSPORTS = {"ssh", "telnet", "http"}


class ProfileError(ValueError):
    """Raised when a profile is malformed or used incorrectly."""


class MissingVariableError(ProfileError):
    """Raised when a required variable is not supplied for an operation."""


# ---------------------------------------------------------------------------
# Safe templating
# ---------------------------------------------------------------------------
class _StrictFormatter(string.Formatter):
    """A formatter that refuses unknown fields instead of silently blanking
    them, and supports only simple ``{name}`` substitution (no attribute or
    index access, no format specs that could execute arbitrary logic)."""

    def get_field(self, field_name: str, args, kwargs):
        if "." in field_name or "[" in field_name:
            raise MissingVariableError(
                f"Unsupported placeholder {field_name!r}: only simple {{name}} "
                "placeholders are allowed."
            )
        if field_name not in kwargs:
            raise MissingVariableError(f"Missing value for placeholder {field_name!r}")
        return kwargs[field_name], field_name


_FORMATTER = _StrictFormatter()


def render_template(template: str, variables: Dict[str, Any]) -> str:
    """Render ``{name}`` placeholders in *template* from *variables*.

    Unknown placeholders raise :class:`MissingVariableError` rather than
    producing a half-filled command.
    """
    return _FORMATTER.vformat(template, (), variables)


def extract_placeholders(value: Any) -> set:
    """Return the set of ``{name}`` placeholders used anywhere in *value*.

    Walks strings, lists and dicts (so HTTP JSON bodies are covered too).
    Escaped ``{{`` / ``}}`` are ignored.
    """
    names: set = set()
    if isinstance(value, str):
        for _, field_name, _, _ in string.Formatter().parse(value):
            if field_name:
                names.add(field_name.split(".")[0].split("[")[0])
    elif isinstance(value, list):
        for v in value:
            names |= extract_placeholders(v)
    elif isinstance(value, dict):
        for v in value.values():
            names |= extract_placeholders(v)
    return names


# ---------------------------------------------------------------------------
# Data model
# ---------------------------------------------------------------------------
@dataclass
class VariableSpec:
    name: str
    required: bool = False
    secret: bool = False
    default: Optional[Any] = None
    description: str = ""
    min_length: Optional[int] = None
    choices: Optional[List[Any]] = None

    def validate(self, value: Any) -> None:
        if value is None:
            if self.required and self.default is None:
                raise MissingVariableError(f"Variable {self.name!r} is required")
            return
        if self.min_length is not None and len(str(value)) < self.min_length:
            raise ProfileError(
                f"Variable {self.name!r} must be at least {self.min_length} characters"
            )
        if self.choices is not None and value not in self.choices:
            raise ProfileError(
                f"Variable {self.name!r} must be one of {self.choices!r}"
            )


@dataclass
class Step:
    """One step of an operation.

    For ssh/telnet transports use ``command``. For http use ``method`` + ``path``
    (and optionally ``json``/``data``). ``expect`` is an optional substring the
    response/output should contain for the step to count as successful.
    """

    command: Optional[str] = None
    method: Optional[str] = None
    path: Optional[str] = None
    json: Optional[Any] = None
    data: Optional[Any] = None
    expect: Optional[str] = None
    description: str = ""


@dataclass
class Operation:
    name: str
    description: str = ""
    steps: List[Step] = field(default_factory=list)

    def referenced_variables(self) -> set:
        """Names of all ``{placeholders}`` used by this operation's steps."""
        names: set = set()
        for step in self.steps:
            for part in (step.command, step.path):
                names |= extract_placeholders(part or "")
            if step.json is not None:
                names |= extract_placeholders(step.json)
            if step.data is not None:
                names |= extract_placeholders(step.data)
        return names


@dataclass
class Profile:
    id: str
    name: str
    transport: str
    description: str = ""
    connection: Dict[str, Any] = field(default_factory=dict)
    variables: Dict[str, VariableSpec] = field(default_factory=dict)
    operations: Dict[str, Operation] = field(default_factory=dict)
    source_path: Optional[Path] = None

    # -- construction -------------------------------------------------------
    @classmethod
    def from_dict(cls, raw: Dict[str, Any], source_path: Optional[Path] = None) -> "Profile":
        for key in ("id", "name", "transport"):
            if key not in raw:
                raise ProfileError(f"Profile missing required key {key!r}")

        transport = raw["transport"]
        if transport not in VALID_TRANSPORTS:
            raise ProfileError(
                f"Profile {raw['id']!r} has invalid transport {transport!r}; "
                f"expected one of {sorted(VALID_TRANSPORTS)}"
            )

        variables: Dict[str, VariableSpec] = {}
        for var_name, spec in (raw.get("variables") or {}).items():
            spec = spec or {}
            variables[var_name] = VariableSpec(
                name=var_name,
                required=bool(spec.get("required", False)),
                secret=bool(spec.get("secret", False)),
                default=spec.get("default"),
                description=spec.get("description", ""),
                min_length=spec.get("min_length"),
                choices=spec.get("choices"),
            )

        operations: Dict[str, Operation] = {}
        for op_name, op in (raw.get("operations") or {}).items():
            op = op or {}
            steps = [
                Step(
                    command=s.get("command"),
                    method=s.get("method"),
                    path=s.get("path"),
                    json=s.get("json"),
                    data=s.get("data"),
                    expect=s.get("expect"),
                    description=s.get("description", ""),
                )
                for s in (op.get("steps") or [])
            ]
            if not steps:
                raise ProfileError(f"Operation {op_name!r} has no steps")
            _validate_steps(transport, op_name, steps)
            operations[op_name] = Operation(
                name=op_name,
                description=op.get("description", ""),
                steps=steps,
            )

        return cls(
            id=raw["id"],
            name=raw["name"],
            transport=transport,
            description=raw.get("description", ""),
            connection=raw.get("connection") or {},
            variables=variables,
            operations=operations,
            source_path=source_path,
        )

    # -- helpers ------------------------------------------------------------
    def resolve_variables(
        self, supplied: Dict[str, Any], operation: Optional["Operation"] = None
    ) -> Dict[str, Any]:
        """Merge supplied values with defaults and validate against the spec.

        If *operation* is given, a variable's ``required`` flag is only enforced
        when that operation actually references the variable -- so e.g. a
        read-only ``get_status`` need not be given the Wi-Fi password that
        ``set_wifi`` requires.
        """
        referenced = operation.referenced_variables() if operation is not None else None
        resolved: Dict[str, Any] = {}
        for name, spec in self.variables.items():
            value = supplied.get(name, spec.default)
            if referenced is not None and name not in referenced:
                # Not used by this operation: skip the required-check, but still
                # validate (min_length/choices) a value if one was supplied.
                # spec.validate only raises "required" when value is None, which
                # cannot happen here since we gate on `value is not None`.
                if value is not None and name in supplied:
                    spec.validate(value)
                    resolved[name] = value
                continue
            spec.validate(value)
            if value is not None:
                resolved[name] = value
        # Allow extra variables not declared in the profile (e.g. ad-hoc),
        # but declared-and-validated ones win.
        for name, value in supplied.items():
            resolved.setdefault(name, value)
        return resolved

    def operation(self, op_name: str) -> Operation:
        if op_name not in self.operations:
            raise ProfileError(
                f"Profile {self.id!r} has no operation {op_name!r}; "
                f"available: {sorted(self.operations)}"
            )
        return self.operations[op_name]


def _validate_steps(transport: str, op_name: str, steps: List[Step]) -> None:
    for i, step in enumerate(steps):
        if transport in ("ssh", "telnet"):
            if not step.command:
                raise ProfileError(
                    f"Operation {op_name!r} step {i}: {transport} steps need a 'command'"
                )
        elif transport == "http":
            if not step.method or not step.path:
                raise ProfileError(
                    f"Operation {op_name!r} step {i}: http steps need 'method' and 'path'"
                )


# ---------------------------------------------------------------------------
# Loading
# ---------------------------------------------------------------------------
def load_profile(path: Path) -> Profile:
    path = Path(path)
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        raise ProfileError(f"{path}: invalid JSON: {exc}") from exc
    return Profile.from_dict(raw, source_path=path)


def load_profiles(directory: Path) -> Dict[str, Profile]:
    """Load every ``*.json`` profile in *directory*, keyed by profile id."""
    directory = Path(directory)
    profiles: Dict[str, Profile] = {}
    for file in sorted(directory.glob("*.json")):
        profile = load_profile(file)
        if profile.id in profiles:
            raise ProfileError(
                f"Duplicate profile id {profile.id!r} "
                f"({profiles[profile.id].source_path} and {file})"
            )
        profiles[profile.id] = profile
    return profiles
