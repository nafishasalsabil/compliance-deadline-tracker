from __future__ import annotations

import enum


class ComplianceFrequency(str, enum.Enum):
    """Supported recurrence for compliance items."""

    monthly = "monthly"
    quarterly = "quarterly"
    yearly = "yearly"
    custom = "custom"


class ComplianceInstanceStatus(str, enum.Enum):
    """Supported lifecycle states for a compliance instance."""

    pending = "pending"
    in_progress = "in_progress"
    submitted = "submitted"
    verified = "verified"
    overdue = "overdue"


class DocumentCheckStatus(str, enum.Enum):
    """Checklist status for a required/optional document on an instance."""

    missing = "missing"
    provided = "provided"
    waived = "waived"
