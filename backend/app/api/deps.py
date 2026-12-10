from typing import Annotated, Optional

from fastapi import Depends, Header
from sqlalchemy.orm import Session

from app.db.models import Organization
from app.db.session import get_session
from app.services import workspaces

# scope="function": the session's commit runs before the response is sent. With the default
# ("request") FastAPI sends the response first, so a client could use a just-issued workspace
# token, or read back a just-saved record, before the commit landed, and a failed commit would be
# hidden behind a success response.
SessionDep = Annotated[Session, Depends(get_session, scope="function")]


def get_workspace(session: SessionDep,
                  x_workspace_token: Annotated[Optional[str], Header(description="Workspace token from POST /api/demo/session")] = None
                  ) -> Organization:
    return workspaces.resolve(session, x_workspace_token)


WorkspaceDep = Annotated[Organization, Depends(get_workspace)]
