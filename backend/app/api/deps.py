from typing import Annotated, Optional

from fastapi import Depends, Header
from sqlalchemy.orm import Session

from app.db.models import Organization
from app.db.session import get_session
from app.services import workspaces

SessionDep = Annotated[Session, Depends(get_session)]


def get_workspace(session: SessionDep,
                  x_workspace_token: Annotated[Optional[str], Header(description="Workspace token from POST /api/demo/session")] = None
                  ) -> Organization:
    return workspaces.resolve(session, x_workspace_token)


WorkspaceDep = Annotated[Organization, Depends(get_workspace)]
