"""Report and export downloads. Figures come from saved evaluation snapshots (see services/reports.py)."""

import re
from datetime import date

from fastapi import APIRouter, Response

from app import security
from app.api.deps import SessionDep, WorkspaceDep
from app.config import settings
from app.services import initiatives as svc
from app.services import reports

router = APIRouter(prefix="/api", tags=["Reports and exports"])


def _limit(org) -> None:
    security.enforce("reports", str(org.id), settings.reports_per_hour, 3600,
                     "Too many reports generated in the last hour. Try again later.")


def _filename(name: str, ext: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")[:60] or "report"
    return f"aigraveyard-{slug}-{date.today().isoformat()}.{ext}"


def _download(body: bytes | str, media: str, filename: str) -> Response:
    return Response(content=body, media_type=media,
                    headers={"Content-Disposition": f'attachment; filename="{filename}"'})


@router.get("/initiatives/{initiative_id}/report.pdf", summary="Executive PDF report for one initiative")
def initiative_pdf(initiative_id: str, session: SessionDep, org: WorkspaceDep):
    ini = svc.get(session, org, initiative_id)
    _limit(org)
    return _download(reports.initiative_pdf(session, org, ini), "application/pdf", _filename(ini.name, "pdf"))


@router.get("/initiatives/{initiative_id}/export.csv", summary="CSV export of one initiative's latest evaluation")
def initiative_csv(initiative_id: str, session: SessionDep, org: WorkspaceDep):
    ini = svc.get(session, org, initiative_id)
    _limit(org)
    return _download(reports.initiative_csv(session, org, ini), "text/csv; charset=utf-8", _filename(ini.name, "csv"))


@router.get("/portfolio/report.pdf", summary="Executive PDF report for the whole portfolio")
def portfolio_pdf(session: SessionDep, org: WorkspaceDep):
    _limit(org)
    return _download(reports.portfolio_pdf(session, org), "application/pdf", _filename("portfolio", "pdf"))


@router.get("/portfolio/export.csv", summary="CSV export: one row per evaluated initiative")
def portfolio_csv(session: SessionDep, org: WorkspaceDep):
    _limit(org)
    return _download(reports.portfolio_csv(session, org), "text/csv; charset=utf-8", _filename("portfolio", "csv"))
