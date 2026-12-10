"""
Workspaces and the public demo.

Isolation model
---------------
Every visitor of the public demo gets a private workspace (an `organizations` row)
pre-loaded with the eight FICTIONAL sample initiatives. The browser holds a random
256-bit token; the server stores only its SHA-256 hash. Every data endpoint resolves
the workspace from the token and filters by `organization_id`, so one visitor can
never see or change another visitor's data. Demo workspaces expire after a period of
inactivity and are purged automatically (cascade delete).
"""

from __future__ import annotations

import hashlib
import json
import secrets
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Optional

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.db.models import CriteriaSet, Department, Initiative, Organization, RecommendationSettings
from app.config import settings
from app.errors import Unauthorized
from app.schemas.initiatives import InitiativeCreate
from app.services import evaluation as ev
from app.services import initiatives as svc
from app.services import settings as settings_svc

SEED_FILE = Path(__file__).resolve().parents[3] / "database" / "seed" / "sample_initiatives.json"


def _hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def _now() -> datetime:
    return datetime.now(timezone.utc)


def load_seed() -> dict:
    return json.loads(SEED_FILE.read_text())


def seed_to_create(item: dict) -> InitiativeCreate:
    return InitiativeCreate(
        name=item["name"], department=item.get("department"), owner_name=item.get("owner"),
        business_problem=item["business_problem"], proposed_solution=item["proposed_solution"],
        existing_process=item.get("existing_process"), expected_benefits=item.get("expected_benefits"),
        technologies=item.get("technologies", []), timeline_months=item.get("timeline_months"),
        data_availability=item.get("data_availability"), technical_complexity=item.get("technical_complexity"),
        regulatory_considerations=item.get("regulatory_considerations"), status=item.get("status", "Draft"),
        scores=item["scores"], financials=item["financials"],
        risks=[{"category": r["category"], "probability": r["probability"], "impact": r["impact"],
                "status": r.get("status", "open"), "mitigation_plan": r.get("notes")} for r in item.get("risks", [])],
    )


def seed_samples(s: Session, org: Organization) -> list[Initiative]:
    created = []
    for item in load_seed()["initiatives"]:
        ini = svc.create(s, org, seed_to_create(item), is_sample=True)
        ev.evaluate(s, org, ini)
        created.append(ini)
    return created


def purge_expired(s: Session) -> int:
    result = s.execute(delete(Organization).where(Organization.expires_at.is_not(None),
                                                  Organization.expires_at < _now()))
    return result.rowcount or 0


def demo_ttl() -> timedelta:
    return timedelta(days=settings.demo_ttl_days)


def create_demo(s: Session) -> tuple[Organization, str]:
    from sqlalchemy import func
    from app.security import ServiceUnavailable
    purge_expired(s)
    active = s.scalar(select(func.count()).select_from(Organization).where(Organization.expires_at.is_not(None)))
    if active >= settings.max_active_demo_workspaces:
        raise ServiceUnavailable("The public demo has reached its capacity. Try again later.")
    token = secrets.token_urlsafe(32)
    seed = load_seed()["organization"]
    org = Organization(name=seed["name"], industry=seed.get("industry"), is_sample=True,
                       workspace_token_hash=_hash(token), expires_at=_now() + demo_ttl())
    s.add(org)
    s.flush()
    settings_svc.initialise(s, org)
    seed_samples(s, org)
    return org, token


def resolve(s: Session, token: Optional[str]) -> Organization:
    if not token:
        raise Unauthorized("Missing workspace token. Start a demo session first.")
    org = s.scalar(select(Organization).where(Organization.workspace_token_hash == _hash(token)))
    if org is None or (org.expires_at is not None and org.expires_at < _now()):
        raise Unauthorized("This demo session has expired or does not exist. Start a new one.")
    org.last_seen_at = _now()
    if org.expires_at is not None:
        org.expires_at = _now() + demo_ttl()      # sliding expiry while the visitor is active
    return org


def reset(s: Session, org: Organization) -> None:
    """Restore the workspace to the original fictional sample portfolio and default settings."""
    for model in (Initiative, CriteriaSet, Department):
        s.execute(delete(model).where(model.organization_id == org.id))
    s.execute(delete(RecommendationSettings).where(RecommendationSettings.organization_id == org.id))
    s.flush()
    s.expire_all()
    settings_svc.initialise(s, org)
    seed_samples(s, org)


def describe(org: Organization) -> dict:
    return {"workspace_id": str(org.id), "organization": org.name, "is_demo": org.is_sample,
            "expires_at": org.expires_at.isoformat() if org.expires_at else None,
            "notice": "Demo workspace: all organizations, initiatives and figures are fictional sample data."}
