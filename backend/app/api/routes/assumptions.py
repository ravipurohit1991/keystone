from fastapi import APIRouter, Depends
from sqlmodel import Session, select

from app.api.helpers import (
    assumption_to_read,
    downstream_decisions,
    get_assumption_or_404,
    load_graph,
)
from app.core.db import get_session
from app.models import Assumption, Link, Tremor, utcnow
from app.schemas import (
    AffectedDecision,
    AssumptionCreate,
    AssumptionRead,
    AssumptionUpdate,
    StatusChange,
    StatusChangeResponse,
)
from app.services.stress import compute_stress

router = APIRouter(prefix="/assumptions", tags=["assumptions"])


@router.get("", response_model=list[AssumptionRead])
def list_assumptions(session: Session = Depends(get_session)) -> list[AssumptionRead]:
    assumptions = session.exec(select(Assumption)).all()
    links = list(session.exec(select(Link)).all())
    return [assumption_to_read(a, links) for a in assumptions]


@router.post("", response_model=AssumptionRead, status_code=201)
def create_assumption(
    payload: AssumptionCreate, session: Session = Depends(get_session)
) -> AssumptionRead:
    assumption = Assumption(**payload.model_dump())
    session.add(assumption)
    session.commit()
    session.refresh(assumption)
    return assumption_to_read(assumption, [])


@router.patch("/{assumption_id}", response_model=AssumptionRead)
def update_assumption(
    assumption_id: int, payload: AssumptionUpdate, session: Session = Depends(get_session)
) -> AssumptionRead:
    assumption = get_assumption_or_404(session, assumption_id)
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(assumption, field, value)
    assumption.updated_at = utcnow()
    session.add(assumption)
    session.commit()
    session.refresh(assumption)
    links = list(session.exec(select(Link)).all())
    return assumption_to_read(assumption, links)


@router.patch("/{assumption_id}/status", response_model=StatusChangeResponse)
def change_status(
    assumption_id: int, payload: StatusChange, session: Session = Depends(get_session)
) -> StatusChangeResponse:
    assumption = get_assumption_or_404(session, assumption_id)
    old_status = assumption.status
    if old_status != payload.status:
        session.add(
            Tremor(
                assumption_id=assumption_id,
                old_status=old_status,
                new_status=payload.status,
                note=payload.note,
            )
        )
        assumption.status = payload.status
        assumption.updated_at = utcnow()
        session.add(assumption)
        session.commit()
        session.refresh(assumption)

    assumptions, decisions, links = load_graph(session)
    stress = compute_stress(decisions, assumptions, links)
    affected = downstream_decisions(assumption_id, decisions, links)
    affected.sort(key=lambda d: stress.get(d.id, 0.0), reverse=True)
    return StatusChangeResponse(
        assumption=assumption_to_read(assumption, links),
        affected=[
            AffectedDecision(id=d.id, title=d.title, stress=stress.get(d.id, 0.0)) for d in affected
        ],
    )


@router.delete("/{assumption_id}", status_code=204)
def delete_assumption(assumption_id: int, session: Session = Depends(get_session)) -> None:
    assumption = get_assumption_or_404(session, assumption_id)
    for link in session.exec(select(Link).where(Link.assumption_id == assumption_id)):
        session.delete(link)
    for tremor in session.exec(select(Tremor).where(Tremor.assumption_id == assumption_id)):
        session.delete(tremor)
    session.delete(assumption)
    session.commit()
