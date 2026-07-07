import pytest

from app.models import Assumption, AssumptionStatus, Decision, Link
from app.services.stress import (
    compute_stress,
    compute_stress_with_loads,
    would_create_cycle,
)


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


def test_link_loads_match_stress_breakdown() -> None:
    assumptions = [
        make_assumption(1, AssumptionStatus.SHIFTED),
        make_assumption(2, AssumptionStatus.BROKEN),
        make_assumption(3, AssumptionStatus.HOLDS),
    ]
    links = [
        Link(id=10, decision_id=1, assumption_id=1, weight=5),
        Link(id=11, decision_id=1, assumption_id=2, weight=3),
        Link(id=12, decision_id=1, assumption_id=3, weight=2),
    ]
    stress, loads = compute_stress_with_loads([make_decision(1)], assumptions, links)
    # (5 * 0.5 + 3 * 1.0 + 2 * 0.0) / 10 = 0.55
    assert stress[1] == pytest.approx(0.55)
    assert loads == {10: pytest.approx(2.5), 11: pytest.approx(3.0), 12: pytest.approx(0.0)}


def test_link_loads_through_damping_chain() -> None:
    assumptions = [make_assumption(1, AssumptionStatus.BROKEN)]
    decisions = [make_decision(1), make_decision(2), make_decision(3)]
    links = [
        Link(id=20, decision_id=1, assumption_id=1, weight=3),
        Link(id=21, decision_id=2, upstream_decision_id=1, weight=2),
        Link(id=22, decision_id=2, assumption_id=1, weight=2),
    ]
    stress, loads = compute_stress_with_loads(decisions, assumptions, links)
    # Decision 1: load 3 * 1.0 = 3, weight 3 -> stress 1.0
    # Decision 2: (2 * 1.0 * 0.7 + 2 * 1.0) / 4 = 0.85
    assert stress[1] == pytest.approx(1.0)
    assert stress[2] == pytest.approx(0.85)
    assert loads[20] == pytest.approx(3.0)
    assert loads[21] == pytest.approx(1.4)  # 2 * 1.0 * 0.7
    assert loads[22] == pytest.approx(2.0)  # 2 * 1.0


def test_absorbed_link_loads_are_zero() -> None:
    assumptions = [
        make_assumption(1, AssumptionStatus.BROKEN),
        make_assumption(2, AssumptionStatus.HOLDS),
    ]
    links = [
        Link(id=30, decision_id=1, assumption_id=1, weight=2, absorbed=True),
        Link(id=31, decision_id=1, assumption_id=2, weight=2),
    ]
    stress, loads = compute_stress_with_loads([make_decision(1)], assumptions, links)
    assert stress[1] == 0.0
    assert loads[30] == 0.0
    assert loads[31] == 0.0


def test_link_loads_sums_reconstruct_stress() -> None:
    """The sum of link loads divided by total weight must equal stress."""
    assumptions = [
        make_assumption(1, AssumptionStatus.SHIFTED),
        make_assumption(2, AssumptionStatus.BROKEN),
    ]
    decisions = [make_decision(1), make_decision(2)]
    links = [
        Link(id=40, decision_id=1, assumption_id=1, weight=4),
        Link(id=41, decision_id=1, assumption_id=2, weight=2),
        Link(id=42, decision_id=2, upstream_decision_id=1, weight=3),
    ]
    stress, loads = compute_stress_with_loads(decisions, assumptions, links)
    # Manual reconstruction: total load / total weight for each decision.
    # Stress is rounded to 4 dp to match the on-the-wire representation.
    for decision in decisions:
        own = [link for link in links if link.decision_id == decision.id]
        total_weight = sum(link.weight for link in own)
        total_load = sum(loads[link.id] for link in own if link.id is not None)
        assert stress[decision.id] == pytest.approx(round(total_load / total_weight, 4))
