from fastapi import HTTPException
from sqlmodel import Session, select

from app.models import Assumption, Decision, Link, Tremor
from app.schemas import (
    AssumptionRead,
    DecisionRead,
    GraphResponse,
    LinkRead,
    TremorRead,
)
from app.services.stress import compute_stress_with_loads


def get_assumption_or_404(session: Session, assumption_id: int) -> Assumption:
    assumption = session.get(Assumption, assumption_id)
    if assumption is None:
        raise HTTPException(status_code=404, detail="Assumption not found")
    return assumption


def get_decision_or_404(session: Session, decision_id: int) -> Decision:
    decision = session.get(Decision, decision_id)
    if decision is None:
        raise HTTPException(status_code=404, detail="Decision not found")
    return decision


def load_graph(session: Session) -> tuple[list[Assumption], list[Decision], list[Link]]:
    assumptions = list(session.exec(select(Assumption)).all())
    decisions = list(session.exec(select(Decision)).all())
    links = list(session.exec(select(Link)).all())
    return assumptions, decisions, links


def link_to_read(link: Link, loads: dict[int, float] | None = None) -> LinkRead:
    return LinkRead(
        id=link.id,
        decision_id=link.decision_id,
        source_type=link.source_type,
        source_id=link.source_id,
        weight=link.weight,
        absorbed=link.absorbed,
        absorbed_note=link.absorbed_note,
        load=(loads or {}).get(link.id, 0.0) if link.id is not None else 0.0,
    )


def assumption_to_read(assumption: Assumption, links: list[Link]) -> AssumptionRead:
    dependent_count = sum(1 for link in links if link.assumption_id == assumption.id)
    return AssumptionRead(
        id=assumption.id,
        title=assumption.title,
        statement=assumption.statement,
        status=assumption.status,
        confidence=assumption.confidence,
        dependent_count=dependent_count,
        created_at=assumption.created_at,
        updated_at=assumption.updated_at,
    )


def decision_to_read(decision: Decision, stress: dict[int, float]) -> DecisionRead:
    return DecisionRead(
        id=decision.id,
        title=decision.title,
        description=decision.description,
        state=decision.state,
        superseded_by_id=decision.superseded_by_id,
        stress=stress.get(decision.id, 0.0),
        created_at=decision.created_at,
        updated_at=decision.updated_at,
    )


def build_graph_response(session: Session) -> GraphResponse:
    assumptions, decisions, links = load_graph(session)
    stress, link_loads = compute_stress_with_loads(decisions, assumptions, links)
    titles = {a.id: a.title for a in assumptions}
    tremors = session.exec(
        select(Tremor).order_by(Tremor.created_at.desc(), Tremor.id.desc())
    ).all()
    return GraphResponse(
        assumptions=[assumption_to_read(a, links) for a in assumptions],
        decisions=[decision_to_read(d, stress) for d in decisions],
        links=[link_to_read(link, link_loads) for link in links],
        tremors=[
            TremorRead(
                id=t.id,
                assumption_id=t.assumption_id,
                assumption_title=titles.get(t.assumption_id, "(deleted)"),
                old_status=t.old_status,
                new_status=t.new_status,
                note=t.note,
                created_at=t.created_at,
            )
            for t in tremors[:30]
        ],
    )


def downstream_decisions(
    assumption_id: int, decisions: list[Decision], links: list[Link]
) -> list[Decision]:
    """Active decisions that rest, directly or transitively, on this assumption.

    Absorbed links do not propagate: the shift was already accepted there.
    """
    live_links = [link for link in links if not link.absorbed]
    affected_ids = {link.decision_id for link in live_links if link.assumption_id == assumption_id}
    changed = True
    while changed:
        changed = False
        for link in live_links:
            if link.upstream_decision_id in affected_ids and link.decision_id not in affected_ids:
                affected_ids.add(link.decision_id)
                changed = True
    return [d for d in decisions if d.id in affected_ids and d.state == "active"]
