import pytest

from app.models import Assumption, AssumptionStatus, Decision, Link
from app.services.stress import compute_stress, would_create_cycle


def make_assumption(assumption_id: int, status: AssumptionStatus) -> Assumption:
    return Assumption(id=assumption_id, title=f"A{assumption_id}", status=status)


def make_decision(decision_id: int) -> Decision:
    return Decision(id=decision_id, title=f"D{decision_id}")


def test_decision_without_links_has_zero_stress() -> None:
    stress = compute_stress([make_decision(1)], [], [])
    assert stress[1] == 0.0


def test_weighted_average_over_assumptions() -> None:
    assumptions = [
        make_assumption(1, AssumptionStatus.SHIFTED),
        make_assumption(2, AssumptionStatus.BROKEN),
        make_assumption(3, AssumptionStatus.HOLDS),
    ]
    links = [
        Link(id=1, decision_id=1, assumption_id=1, weight=5),
        Link(id=2, decision_id=1, assumption_id=2, weight=3),
        Link(id=3, decision_id=1, assumption_id=3, weight=2),
    ]
    stress = compute_stress([make_decision(1)], assumptions, links)
    # (5 * 0.5 + 3 * 1.0 + 2 * 0.0) / 10
    assert stress[1] == pytest.approx(0.55)


def test_damping_chain_through_decisions() -> None:
    assumptions = [make_assumption(1, AssumptionStatus.BROKEN)]
    decisions = [make_decision(1), make_decision(2), make_decision(3)]
    links = [
        Link(id=1, decision_id=1, assumption_id=1, weight=3),
        Link(id=2, decision_id=2, upstream_decision_id=1, weight=3),
        Link(id=3, decision_id=3, upstream_decision_id=2, weight=3),
    ]
    stress = compute_stress(decisions, assumptions, links)
    assert stress[1] == pytest.approx(1.0)
    assert stress[2] == pytest.approx(0.7)
    assert stress[3] == pytest.approx(0.49)


def test_absorbed_link_carries_no_load_but_keeps_weight() -> None:
    assumptions = [
        make_assumption(1, AssumptionStatus.BROKEN),
        make_assumption(2, AssumptionStatus.HOLDS),
    ]
    links = [
        Link(id=1, decision_id=1, assumption_id=1, weight=2, absorbed=True),
        Link(id=2, decision_id=1, assumption_id=2, weight=2),
    ]
    stress = compute_stress([make_decision(1)], assumptions, links)
    assert stress[1] == 0.0


def test_cycle_detection() -> None:
    links = [
        Link(id=1, decision_id=2, upstream_decision_id=1, weight=3),
        Link(id=2, decision_id=3, upstream_decision_id=2, weight=3),
    ]
    assert would_create_cycle(links, decision_id=1, upstream_id=1)  # self
    assert would_create_cycle(links, decision_id=1, upstream_id=2)  # direct back-edge
    assert would_create_cycle(links, decision_id=1, upstream_id=3)  # transitive
    assert not would_create_cycle(links, decision_id=3, upstream_id=1)
