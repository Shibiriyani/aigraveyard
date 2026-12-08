"""
Weighted evaluation scorecard.

Every criterion is rated 1-10 by the evaluator. Some criteria are rated so that a
HIGH number is BAD (e.g. implementation complexity: 10 = extremely complex). Those
are flipped before weighting so that, after normalisation, a higher number is
always more favourable:

    favourable = raw                 if direction == "higher_is_better"
    favourable = 11 - raw            if direction == "lower_is_better"

The favourable score is then mapped from the 1..10 scale onto 0..1 and multiplied
by the criterion weight (weights sum to 100):

    points_i = weight_i * (favourable_i - 1) / 9
    total    = sum(points_i)                       -> 0..100

Mapping 1 -> 0 (rather than 1 -> 10%) means an initiative rated the worst
possible on everything scores 0, and the best possible scores 100, so the full
0-100 range is meaningful.
"""

from __future__ import annotations

from dataclasses import dataclass, asdict

HIGHER_IS_BETTER = "higher_is_better"
LOWER_IS_BETTER = "lower_is_better"


@dataclass(frozen=True)
class Criterion:
    key: str
    name: str
    default_weight: float
    direction: str
    rating_guide: str


DEFAULT_CRITERIA: list[Criterion] = [
    Criterion("business_impact", "Business impact", 25, HIGHER_IS_BETTER,
              "1 = negligible effect on strategic goals, 10 = transforms a core business outcome"),
    Criterion("financial_return", "Financial return", 20, HIGHER_IS_BETTER,
              "1 = no credible return, 10 = strong, well-evidenced return"),
    Criterion("technical_feasibility", "Technical feasibility", 15, HIGHER_IS_BETTER,
              "1 = unproven technology, 10 = mature, proven technology"),
    Criterion("customer_value", "Customer value", 15, HIGHER_IS_BETTER,
              "1 = customers will not notice, 10 = clear improvement customers value"),
    Criterion("organizational_readiness", "Organizational readiness", 10, HIGHER_IS_BETTER,
              "1 = no sponsor, skills or change capacity, 10 = sponsor, skills and capacity in place"),
    Criterion("implementation_complexity", "Implementation complexity", 5, LOWER_IS_BETTER,
              "1 = simple, 10 = extremely complex (flipped before scoring)"),
    Criterion("data_readiness", "Data readiness", 5, HIGHER_IS_BETTER,
              "1 = data missing or unusable, 10 = clean, accessible, governed data"),
    Criterion("risk_and_compliance", "Risk and compliance exposure", 5, LOWER_IS_BETTER,
              "1 = minimal exposure, 10 = severe regulatory or ethical exposure (flipped before scoring)"),
]

CRITERIA_BY_KEY = {c.key: c for c in DEFAULT_CRITERIA}


def default_weights() -> dict[str, float]:
    return {c.key: c.default_weight for c in DEFAULT_CRITERIA}


class ScoringError(ValueError):
    def __init__(self, errors: list[str]):
        super().__init__("; ".join(errors))
        self.errors = errors


def validate_weights(weights: dict[str, float]) -> list[str]:
    errors = []
    expected, given = set(CRITERIA_BY_KEY), set(weights)
    if missing := expected - given:
        errors.append(f"Missing weights for: {', '.join(sorted(missing))}.")
    if unknown := given - expected:
        errors.append(f"Unknown criteria: {', '.join(sorted(unknown))}.")
    if any(w < 0 for w in weights.values()):
        errors.append("Weights cannot be negative.")
    total = sum(weights.values())
    if abs(total - 100) > 1e-6:
        errors.append(f"Weights must total 100% (currently {total:g}%).")
    return errors


def validate_scores(scores: dict[str, float]) -> list[str]:
    errors = []
    if missing := set(CRITERIA_BY_KEY) - set(scores):
        errors.append(f"Missing scores for: {', '.join(sorted(missing))}.")
    if unknown := set(scores) - set(CRITERIA_BY_KEY):
        errors.append(f"Unknown criteria: {', '.join(sorted(unknown))}.")
    for key, value in scores.items():
        if not 1 <= value <= 10:
            errors.append(f"Score for {key} must be between 1 and 10 (got {value}).")
    return errors


def normalize(raw: float, direction: str) -> float:
    return raw if direction == HIGHER_IS_BETTER else 11 - raw


@dataclass
class Contribution:
    key: str
    name: str
    raw_score: float
    direction: str
    favourable_score: float
    weight: float
    points: float
    max_points: float
    explanation: str


@dataclass
class ScoreResult:
    total: float
    contributions: list[Contribution]
    weights: dict[str, float]

    def to_dict(self) -> dict:
        return asdict(self)


def score(scores: dict[str, float], weights: dict[str, float] | None = None) -> ScoreResult:
    weights = weights or default_weights()
    errors = validate_weights(weights) + validate_scores(scores)
    if errors:
        raise ScoringError(errors)

    contributions = []
    for c in DEFAULT_CRITERIA:
        raw = scores[c.key]
        fav = normalize(raw, c.direction)
        w = weights[c.key]
        pts = w * (fav - 1) / 9
        flip = f" (rated {raw:g} where lower is better, so flipped to {fav:g})" if c.direction == LOWER_IS_BETTER else ""
        explanation = (f"{c.name}: scored {fav:g}/10{flip}; "
                       f"weight {w:g}% x ({fav:g} - 1) / 9 = {pts:.2f} of {w:g} possible points.")
        contributions.append(Contribution(c.key, c.name, raw, c.direction, fav, w, pts, w, explanation))

    return ScoreResult(total=sum(x.points for x in contributions), contributions=contributions, weights=dict(weights))
