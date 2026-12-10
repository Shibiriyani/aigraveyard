"""Application errors and their HTTP mapping. All error bodies use {"detail": [messages]}."""

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from sqlalchemy.exc import IntegrityError


class AppError(Exception):
    status_code = 400

    def __init__(self, *messages: str):
        super().__init__("; ".join(messages))
        self.messages = list(messages)


class NotFound(AppError):
    status_code = 404


class Conflict(AppError):
    status_code = 409


class Unprocessable(AppError):
    status_code = 422


class Unauthorized(AppError):
    status_code = 401


def install_handlers(app: FastAPI) -> None:
    @app.exception_handler(AppError)
    async def _app_error(_: Request, exc: AppError):
        return JSONResponse(status_code=exc.status_code, content={"detail": exc.messages})

    @app.exception_handler(IntegrityError)
    async def _integrity(_: Request, exc: IntegrityError):
        msg = str(exc.orig).split("\n")[0] if exc.orig else "Database constraint violated."
        if "unique" in msg.lower() and "initiatives_organization_id_name_key" in msg:
            msg = "An initiative with this name already exists in your workspace."
        return JSONResponse(status_code=409, content={"detail": [msg]})
