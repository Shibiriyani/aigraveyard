"""Optional AI assistant and the always-available rule-based assumption review."""

from typing import Literal, Optional

from fastapi import APIRouter
from pydantic import BaseModel, ConfigDict, Field

from app import security
from app.api.deps import SessionDep, WorkspaceDep
from app.config import settings
from app.services import assistant
from app.services import initiatives as svc
from app.services import review

router = APIRouter(prefix="/api", tags=["Assistant and review"])


class AskIn(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    task: Literal[tuple(assistant.TASKS)]  # type: ignore[valid-type]
    initiative_id: Optional[str] = None
    question: Optional[str] = Field(None, max_length=1000)
    business_context: Optional[str] = Field(None, max_length=2000)


@router.get("/initiatives/{initiative_id}/review", summary="Rule-based assumption check (deterministic, no AI)")
def assumption_review(initiative_id: str, session: SessionDep, org: WorkspaceDep):
    return {"ai_generated": False, "findings": review.review(svc.get(session, org, initiative_id))}


@router.get("/assistant/status", summary="Whether the optional AI assistant is configured")
def assistant_status():
    return assistant.status()


@router.post("/assistant", summary="Ask the optional AI assistant (grounded in saved evaluation data)")
def ask(data: AskIn, session: SessionDep, org: WorkspaceDep):
    ini = svc.get(session, org, data.initiative_id) if data.initiative_id else None
    if settings.ai_enabled:
        security.enforce("assistant", str(org.id), settings.assistant_per_hour, 3600,
                         "The assistant limit for this workspace has been reached. Try again later.")
    return assistant.ask(session, org, data.task, ini, data.question, data.business_context)
