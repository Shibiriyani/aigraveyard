"""
AI risk assessment (5 x 5 probability-impact matrix).

    severity = probability (1-5) x impact (1-5)        -> 1..25

    1-4   Low
    5-9   Medium
    10-14 High
    15-25 Critical

A risk is "unresolved" unless its status is "resolved". Unresolved critical risks
can override an otherwise favourable recommendation (see recommendation.py).

Mitigation suggestions below are static, rule-based guidance written for this
project, not AI-generated, so they are available without any API key.
"""

from __future__ import annotations

from dataclasses import dataclass, asdict

RISK_CATEGORIES: dict[str, dict[str, str]] = {
    "data_privacy": {
        "name": "Data privacy",
        "mitigation": "Minimise personal data sent to the model, run a privacy impact assessment, and confirm data-processing terms with any vendor.",
    },
    "cybersecurity": {
        "name": "Cybersecurity",
        "mitigation": "Threat-model the integration (including prompt injection), restrict model permissions, and add logging and monitoring.",
    },
    "regulatory_compliance": {
        "name": "Regulatory compliance",
        "mitigation": "Get a legal/compliance review before launch, document model decisions, and keep a human accountable for regulated outcomes.",
    },
    "accuracy_hallucination": {
        "name": "Hallucinations and accuracy",
        "mitigation": "Ground outputs in approved sources, measure accuracy on a test set before launch, and keep human review for high-stakes outputs.",
    },
    "employee_adoption": {
        "name": "Employee adoption",
        "mitigation": "Involve end users in design, run a pilot with champions, and fund training and change management.",
    },
    "vendor_dependency": {
        "name": "Vendor dependency",
        "mitigation": "Abstract the model behind an internal interface, negotiate exit and data-portability terms, and evaluate a second provider.",
    },
    "integration_complexity": {
        "name": "Integration complexity",
        "mitigation": "Map every system touchpoint early, prototype the hardest integration first, and phase the rollout.",
    },
    "data_quality": {
        "name": "Data quality",
        "mitigation": "Profile the data before building, assign data owners, and set quality thresholds the pipeline must meet.",
    },
    "ethical_concerns": {
        "name": "Ethical concerns",
        "mitigation": "Test for bias across affected groups, publish an internal use policy, and provide a route to contest automated decisions.",
    },
    "financial_uncertainty": {
        "name": "Financial uncertainty",
        "mitigation": "Run pessimistic scenarios, stage funding behind pilot milestones, and track realised benefits against the business case.",
    },
}

STATUSES = ("open", "mitigating", "resolved")


def severity_level(severity: int) -> str:
    if severity >= 15:
        return "Critical"
    if severity >= 10:
        return "High"
    if severity >= 5:
        return "Medium"
    return "Low"


@dataclass(frozen=True)
class RiskItem:
    category: str
    probability: int   # 1-5
    impact: int        # 1-5
    status: str = "open"
    notes: str = ""

    def validate(self) -> list[str]:
        errors = []
        if self.category not in RISK_CATEGORIES:
            errors.append(f"Unknown risk category '{self.category}'.")
        if not 1 <= self.probability <= 5:
            errors.append("probability must be between 1 and 5.")
        if not 1 <= self.impact <= 5:
            errors.append("impact must be between 1 and 5.")
        if self.status not in STATUSES:
            errors.append(f"status must be one of {', '.join(STATUSES)}.")
        return errors


@dataclass
class AssessedRisk:
    category: str
    name: str
    probability: int
    impact: int
    severity: int
    level: str
    status: str
    suggested_mitigation: str
    notes: str


@dataclass
class RiskSummary:
    risks: list[AssessedRisk]
    average_severity: float | None        # across all assessed risks, 1..25
    high_priority: list[str]              # unresolved High or Critical, highest first
    unresolved_critical: list[str]
    has_unresolved_critical: bool

    def to_dict(self) -> dict:
        return asdict(self)


class RiskInputError(ValueError):
    def __init__(self, errors: list[str]):
        super().__init__("; ".join(errors))
        self.errors = errors


def assess(items: list[RiskItem]) -> RiskSummary:
    errors = [e for item in items for e in item.validate()]
    if errors:
        raise RiskInputError(errors)

    assessed = []
    for item in items:
        sev = item.probability * item.impact
        meta = RISK_CATEGORIES[item.category]
        assessed.append(AssessedRisk(item.category, meta["name"], item.probability, item.impact,
                                     sev, severity_level(sev), item.status, meta["mitigation"], item.notes))
    assessed.sort(key=lambda a: a.severity, reverse=True)

    unresolved = [a for a in assessed if a.status != "resolved"]
    high_priority = [a.name for a in unresolved if a.level in ("High", "Critical")]
    critical = [a.name for a in unresolved if a.level == "Critical"]
    avg = sum(a.severity for a in assessed) / len(assessed) if assessed else None
    return RiskSummary(assessed, avg, high_priority, critical, bool(critical))
