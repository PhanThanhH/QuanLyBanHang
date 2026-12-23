"""Shared result types for transport engines."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import List, Optional


@dataclass
class StepResult:
    description: str
    sent: str
    output: str = ""
    ok: bool = True
    error: Optional[str] = None
    skipped: bool = False  # true for dry-run


@dataclass
class OperationResult:
    profile_id: str
    operation: str
    transport: str
    host: str
    dry_run: bool
    steps: List[StepResult] = field(default_factory=list)

    @property
    def ok(self) -> bool:
        return all(s.ok for s in self.steps)
