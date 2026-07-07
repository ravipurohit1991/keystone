"""Structural stress engine.

A decision's stress measures how much of its foundation has moved. Each link
contributes `weight x factor` where the factor comes from the source:

- assumption: holds = 0.0, shifted = 0.5, broken = 1.0
- upstream decision: its own stress, damped (a shaky decision transmits most,
  but not all, of its instability to whatever was built on top of it)

Absorbed links contribute nothing — the user has re-examined the decision and
accepted the shift. Stress is the weighted average over all links, in [0, 1].
"""

from app.models import Assumption, AssumptionStatus, Decision, Link

STATUS_FACTOR: dict[AssumptionStatus, float] = {
    AssumptionStatus.HOLDS: 0.0,
    AssumptionStatus.SHIFTED: 0.5,
    AssumptionStatus.BROKEN: 1.0,
}

DAMPING = 0.7

STRESS_ATTENTION_THRESHOLD = 0.25


def compute_stress(
    decisions: list[Decision],
    assumptions: list[Assumption],
    links: list[Link],
) -> dict[int, float]:
    """Return stress in [0, 1] for every decision id, propagated through the DAG."""
    stress, _ = _compute_stress_with_loads(decisions, assumptions, links)
    return stress


def compute_stress_with_loads(
    decisions: list[Decision],
    assumptions: list[Assumption],
    links: list[Link],
) -> tuple[dict[int, float], dict[int, float]]:
    """Stress per decision and per-link load.

    The link load is the weighted contribution that the link makes to the
    *numerator* of its decision's stress (i.e. ``weight * factor`` for
    assumptions, ``weight * upstream_stress * DAMPING`` for upstream
    decisions). Absorbed links contribute 0. The decision's stress is the
    link loads divided by the sum of all (absorbed and live) link weights,
    matching :func:`compute_stress`.
    """
    return _compute_stress_with_loads(decisions, assumptions, links)


def _compute_stress_with_loads(
    decisions: list[Decision],
    assumptions: list[Assumption],
    links: list[Link],
) -> tuple[dict[int, float], dict[int, float]]:
    status_by_assumption = {a.id: a.status for a in assumptions}
    links_by_decision: dict[int, list[Link]] = {d.id: [] for d in decisions if d.id is not None}
    for link in links:
        if link.decision_id in links_by_decision:
            links_by_decision[link.decision_id].append(link)

    stress: dict[int, float] = {}
    loads: dict[int, float] = {}

    def resolve(decision_id: int, trail: frozenset[int]) -> float:
        if decision_id in stress:
            return stress[decision_id]
        if decision_id in trail:  # defensive: cycles are rejected at link creation
            return 0.0
        total_weight = 0.0
        load = 0.0
        for link in links_by_decision.get(decision_id, []):
            total_weight += link.weight
            if link.absorbed:
                if link.id is not None:
                    loads[link.id] = 0.0
                continue
            contribution = 0.0
            if link.assumption_id is not None:
                status = status_by_assumption.get(link.assumption_id)
                if status is not None:
                    contribution = link.weight * STATUS_FACTOR[status]
            elif link.upstream_decision_id is not None:
                upstream = resolve(link.upstream_decision_id, trail | {decision_id})
                contribution = link.weight * upstream * DAMPING
            if link.id is not None:
                loads[link.id] = round(contribution, 4)
            load += contribution
        value = round(load / total_weight, 4) if total_weight else 0.0
        stress[decision_id] = value
        return value

    for decision in decisions:
        if decision.id is not None:
            resolve(decision.id, frozenset())
    return stress, loads


def would_create_cycle(links: list[Link], decision_id: int, upstream_id: int) -> bool:
    """True if making `decision_id` rest on `upstream_id` closes a dependency loop."""
    if decision_id == upstream_id:
        return True
    upstream_of: dict[int, list[int]] = {}
    for link in links:
        if link.upstream_decision_id is not None:
            upstream_of.setdefault(link.decision_id, []).append(link.upstream_decision_id)

    stack = [upstream_id]
    seen: set[int] = set()
    while stack:
        current = stack.pop()
        if current == decision_id:
            return True
        if current in seen:
            continue
        seen.add(current)
        stack.extend(upstream_of.get(current, []))
    return False
