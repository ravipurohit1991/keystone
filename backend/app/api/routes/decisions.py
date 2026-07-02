from fastapi import APIRouter, Depends, HTTPException
from sqlmodel import Session, select

from app.api.helpers import (
    decision_to_read,
    get_decision_or_404,
    link_to_read,
    load_graph,
)
from app.core.db import get_session
from app.models import (
    Decision,
    DecisionState,
    Link,
    Review,
    ReviewAction,
    SourceType,
    utcnow,
)
from app.schemas import (
    DecisionCreate,
    DecisionRead,
    DecisionUpdate,
    LinkRead,
    LinkSpec,
    ReviewCreate,
    ReviewRead,
)
from app.services.stress import compute_stress, would_create_cycle

router = APIRouter(prefix="/decisions", tags=["decisions"])


def _validate_and_build_link(
    session: Session, decision_id: int, spec: LinkSpec, existing: list[Link]
) -> Link:
    for link in existing:
        if (
            link.decision_id == decision_id
            and link.source_id == spec.source_id
            and link.source_type == spec.source_type
        ):
            raise HTTPException(status_code=409, detail="This dependency already exists")
    if spec.source_type == SourceType.ASSUMPTION:
        from app.api.helpers import get_assumption_or_404

        get_assumption_or_404(session, spec.source_id)
        return Link(decision_id=decision_id, assumption_id=spec.source_id, weight=spec.weight)

    get_decision_or_404(session, spec.source_id)
    if would_create_cycle(existing, decision_id, spec.source_id):
        raise HTTPException(status_code=409, detail="That link would make the structure circular")
    return Link(decision_id=decision_id, upstream_decision_id=spec.source_id, weight=spec.weight)


@router.get("", response_model=list[DecisionRead])
def list_decisions(session: Session = Depends(get_session)) -> list[DecisionRead]:
    assumptions, decisions, links = load_graph(session)
    stress = compute_stress(decisions, assumptions, links)
    return [decision_to_read(d, stress) for d in decisions]


@router.post("", response_model=DecisionRead, status_code=201)
def create_decision(
    payload: DecisionCreate, session: Session = Depends(get_session)
) -> DecisionRead:
    decision = Decision(title=payload.title, description=payload.description)
    session.add(decision)
    session.commit()
    session.refresh(decision)

    existing = list(session.exec(select(Link)).all())
    for spec in payload.links:
        link = _validate_and_build_link(session, decision.id, spec, existing)
        existing.append(link)
        session.add(link)
    session.commit()

    assumptions, decisions, links = load_graph(session)
    stress = compute_stress(decisions, assumptions, links)
    session.refresh(decision)
    return decision_to_read(decision, stress)


@router.patch("/{decision_id}", response_model=DecisionRead)
def update_decision(
    decision_id: int, payload: DecisionUpdate, session: Session = Depends(get_session)
) -> DecisionRead:
    decision = get_decision_or_404(session, decision_id)
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(decision, field, value)
    decision.updated_at = utcnow()
    session.add(decision)
    session.commit()

    assumptions, decisions, links = load_graph(session)
    stress = compute_stress(decisions, assumptions, links)
    session.refresh(decision)
    return decision_to_read(decision, stress)


@router.delete("/{decision_id}", status_code=204)
def delete_decision(decision_id: int, session: Session = Depends(get_session)) -> None:
    decision = get_decision_or_404(session, decision_id)
    for link in session.exec(
        select(Link).where(
            (Link.decision_id == decision_id) | (Link.upstream_decision_id == decision_id)
        )
    ):
        session.delete(link)
    for review in session.exec(select(Review).where(Review.decision_id == decision_id)):
        session.delete(review)
    for other in session.exec(select(Decision).where(Decision.superseded_by_id == decision_id)):
        other.superseded_by_id = None
        session.add(other)
    session.delete(decision)
    session.commit()


@router.post("/{decision_id}/links", response_model=LinkRead, status_code=201)
def add_link(decision_id: int, spec: LinkSpec, session: Session = Depends(get_session)) -> LinkRead:
    get_decision_or_404(session, decision_id)
    existing = list(session.exec(select(Link)).all())
    link = _validate_and_build_link(session, decision_id, spec, existing)
    session.add(link)
    session.commit()
    session.refresh(link)
    return link_to_read(link)


@router.get("/{decision_id}/reviews", response_model=list[ReviewRead])
def list_reviews(decision_id: int, session: Session = Depends(get_session)) -> list[ReviewRead]:
    get_decision_or_404(session, decision_id)
    reviews = session.exec(
        select(Review)
        .where(Review.decision_id == decision_id)
        .order_by(Review.created_at.desc(), Review.id.desc())
    ).all()
    return [ReviewRead.model_validate(r, from_attributes=True) for r in reviews]


@router.post("/{decision_id}/reviews", response_model=DecisionRead, status_code=201)
def review_decision(
    decision_id: int, payload: ReviewCreate, session: Session = Depends(get_session)
) -> DecisionRead:
    """Respond to stress. Reaffirm absorbs the current shifts into the decision;
    revise supersedes it with a new decision built on the surviving foundations."""
    decision = get_decision_or_404(session, decision_id)
    if decision.state != DecisionState.ACTIVE:
        raise HTTPException(status_code=409, detail="Only active decisions can be reviewed")

    assumptions, decisions, links = load_graph(session)
    stress = compute_stress(decisions, assumptions, links)
    status_by_assumption = {a.id: a.status for a in assumptions}
    own_links = [link for link in links if link.decision_id == decision_id]

    session.add(Review(decision_id=decision_id, action=payload.action, note=payload.note))

    if payload.action == ReviewAction.REAFFIRM:
        for link in own_links:
            if link.absorbed:
                continue
            stressing = False
            if link.assumption_id is not None:
                stressing = status_by_assumption.get(link.assumption_id) != "holds"
            elif link.upstream_decision_id is not None:
                stressing = stress.get(link.upstream_decision_id, 0.0) > 0
            if stressing:
                link.absorbed = True
                link.absorbed_note = payload.note or "Reaffirmed under stress"
                session.add(link)
        decision.updated_at = utcnow()
        session.add(decision)
        session.commit()
        result = decision
    else:
        if not payload.new_title:
            raise HTTPException(status_code=422, detail="Revising requires a new_title")
        revised = Decision(
            title=payload.new_title,
            description=payload.new_description or decision.description,
        )
        session.add(revised)
        session.commit()
        session.refresh(revised)
        # Carry over only the foundations that still stand.
        active_ids = {d.id for d in decisions if d.state == DecisionState.ACTIVE}
        for link in own_links:
            if link.absorbed:
                continue
            if link.assumption_id is not None:
                if status_by_assumption.get(link.assumption_id) == "holds":
                    session.add(
                        Link(
                            decision_id=revised.id,
                            assumption_id=link.assumption_id,
                            weight=link.weight,
                        )
                    )
            elif (
                link.upstream_decision_id in active_ids and link.upstream_decision_id != revised.id
            ):
                session.add(
                    Link(
                        decision_id=revised.id,
                        upstream_decision_id=link.upstream_decision_id,
                        weight=link.weight,
                    )
                )
        decision.state = DecisionState.SUPERSEDED
        decision.superseded_by_id = revised.id
        decision.updated_at = utcnow()
        session.add(decision)
        session.commit()
        result = revised

    assumptions, decisions, links = load_graph(session)
    stress = compute_stress(decisions, assumptions, links)
    session.refresh(result)
    return decision_to_read(result, stress)
