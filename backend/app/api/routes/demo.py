from fastapi import APIRouter, Depends, HTTPException
from sqlmodel import Session

from app.api.helpers import build_graph_response
from app.core.db import get_session
from app.demo_data import is_empty, seed_demo
from app.schemas import GraphResponse

router = APIRouter(tags=["demo"])


@router.post("/demo", response_model=GraphResponse, status_code=201)
def load_demo(session: Session = Depends(get_session)) -> GraphResponse:
    if not is_empty(session):
        raise HTTPException(status_code=409, detail="Workspace is not empty")
    seed_demo(session)
    return build_graph_response(session)
