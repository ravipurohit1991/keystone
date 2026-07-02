from fastapi import APIRouter, Depends
from sqlmodel import Session

from app.api.helpers import build_graph_response
from app.core.db import get_session
from app.schemas import GraphResponse

router = APIRouter(tags=["graph"])


@router.get("/graph", response_model=GraphResponse)
def get_graph(session: Session = Depends(get_session)) -> GraphResponse:
    return build_graph_response(session)
