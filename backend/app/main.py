import logging

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app import security
from app.api.reports_routes import router as reports_router
from app.api.assistant_routes import router as assistant_router
from app.api.routes import router as stateless_router
from app.api.workspace_routes import demo, health, router as workspace_router
from app.config import settings
from app.errors import install_handlers

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
settings.validate()

app = FastAPI(
    title="AIgraveyard API",
    description=("AI Investment & Opportunity Intelligence. Explainable scoring, financial analysis and "
                 "risk-adjusted recommendations. Start with `POST /api/demo/session`, then send the returned "
                 "token as the `X-Workspace-Token` header."),
    version="0.3.0",
    docs_url="/docs" if settings.enable_api_docs else None,
    redoc_url=None,
    openapi_url="/openapi.json" if settings.enable_api_docs else None,
)

# Browsers reach the API through the Next.js proxy (same origin), so CORS only matters for
# direct browser access. Origins are explicit; production refuses '*' (see config.validate).
app.add_middleware(CORSMiddleware, allow_origins=settings.cors_origins, allow_credentials=False,
                   allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
                   allow_headers=["Content-Type", "X-Workspace-Token"])
security.install(app)
install_handlers(app)
app.include_router(health)
app.include_router(demo)
app.include_router(workspace_router)
app.include_router(reports_router)
app.include_router(assistant_router)
app.include_router(stateless_router)
