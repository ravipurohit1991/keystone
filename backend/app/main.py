from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import assumptions, decisions, demo, graph, links
from app.core.config import settings
from app.core.db import init_db


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    init_db()
    yield


app = FastAPI(
    title="Keystone API",
    description="Belief-dependency engineering: decisions rest on assumptions, "
    "and when an assumption shifts, stress propagates through everything built on it.",
    version="0.1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

api_prefix = "/api"
app.include_router(assumptions.router, prefix=api_prefix)
app.include_router(decisions.router, prefix=api_prefix)
app.include_router(links.router, prefix=api_prefix)
app.include_router(graph.router, prefix=api_prefix)
app.include_router(demo.router, prefix=api_prefix)


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}
