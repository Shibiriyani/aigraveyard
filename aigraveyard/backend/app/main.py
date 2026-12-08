import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import router as stateless_router
from app.api.workspace_routes import demo, router as workspace_router
from app.errors import install_handlers

app = FastAPI(
    title="AIgraveyard API",
    description=("AI Investment & Opportunity Intelligence. Explainable scoring, financial analysis and "
                 "risk-adjusted recommendations. Start with `POST /api/demo/session`, then send the returned "
                 "token as the `X-Workspace-Token` header."),
    version="0.2.0",
)

# In production the Next.js app proxies /api to this service, so CORS is only needed
# for direct browser access during development.
origins = [o.strip() for o in os.environ.get("CORS_ORIGINS", "http://localhost:3000").split(",") if o.strip()]
app.add_middleware(CORSMiddleware, allow_origins=origins, allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
                   allow_headers=["*"])

install_handlers(app)
app.include_router(demo)
app.include_router(workspace_router)
app.include_router(stateless_router)


@app.get("/health", tags=["Reference"])
def health():
    return {"status": "ok"}
