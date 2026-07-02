"""Demo dataset: the decision structure of a small self-funded product studio.

Two tremors have already happened — a regulation draft shifted one assumption
and a discontinued credit program broke another — so the graph loads with
visible stress propagating through the structure.
"""

from sqlmodel import Session, select

from app.models import Assumption, AssumptionStatus, Decision, Link, Tremor


def is_empty(session: Session) -> bool:
    return (
        session.exec(select(Assumption)).first() is None
        and session.exec(select(Decision)).first() is None
    )


def seed_demo(session: Session) -> None:
    a_solo = Assumption(
        title="One developer can maintain the whole stack",
        statement="The product stays simple enough that a single maintainer can ship, "
        "operate and support it without burning out.",
        confidence=75,
    )
    a_residency = Assumption(
        title="EU data-residency rules stay as-is",
        statement="Customer data can keep living in a single EU region without extra "
        "certification or per-country storage requirements.",
        status=AssumptionStatus.SHIFTED,
        confidence=40,
    )
    a_credits = Assumption(
        title="Cloud credits cover infrastructure through Q1",
        statement="The startup credit program pays for compute and storage until at "
        "least the end of Q1, so infra cost is effectively zero.",
        status=AssumptionStatus.BROKEN,
        confidence=10,
    )
    a_desktop = Assumption(
        title="Customers prefer a desktop-first experience",
        statement="Our users do their real work at a desk; mobile is a companion, "
        "not the primary surface.",
        confidence=55,
    )
    a_sqlite = Assumption(
        title="SQLite scales to our write volume",
        statement="Peak write load stays well under what a single-node SQLite with "
        "WAL can absorb for the next year.",
        confidence=85,
    )
    a_smallteams = Assumption(
        title="The core market is small teams, not enterprises",
        statement="Buyers are 2-20 person teams who self-serve; we never need "
        "procurement, SSO checklists or enterprise sales.",
        confidence=70,
    )
    assumptions = [a_solo, a_residency, a_credits, a_desktop, a_sqlite, a_smallteams]
    session.add_all(assumptions)
    session.commit()
    for assumption in assumptions:
        session.refresh(assumption)

    d_region = Decision(
        title="Ship a single-region EU deployment",
        description="One region, one database, no replication story. Chosen for "
        "simplicity and to keep data residency trivially answerable.",
    )
    d_sqlite = Decision(
        title="Use SQLite in production",
        description="No managed database service. Backups are file snapshots; "
        "the whole persistence layer is one file.",
    )
    d_desktop = Decision(
        title="Build a desktop-first interface",
        description="Optimize layouts, shortcuts and density for large screens; "
        "mobile gets a read-only companion view later.",
    )
    d_noops = Decision(
        title="Skip the dedicated ops hire",
        description="No SRE/ops role this year. The deployment stays simple enough "
        "that the founding developer operates it alone.",
    )
    d_annual = Decision(
        title="Commit to annual billing only",
        description="Annual plans only, priced low. Predictable revenue over "
        "conversion-rate optimization.",
    )
    d_analytics = Decision(
        title="Self-host product analytics",
        description="Run our own analytics stack on credit-funded infra instead of "
        "paying for a hosted tool.",
    )
    decisions = [d_region, d_sqlite, d_desktop, d_noops, d_annual, d_analytics]
    session.add_all(decisions)
    session.commit()
    for decision in decisions:
        session.refresh(decision)

    links = [
        Link(decision_id=d_region.id, assumption_id=a_residency.id, weight=5),
        Link(decision_id=d_region.id, assumption_id=a_credits.id, weight=3),
        Link(decision_id=d_sqlite.id, assumption_id=a_sqlite.id, weight=5),
        Link(decision_id=d_sqlite.id, assumption_id=a_solo.id, weight=2),
        Link(decision_id=d_desktop.id, assumption_id=a_desktop.id, weight=4),
        Link(decision_id=d_desktop.id, assumption_id=a_smallteams.id, weight=2),
        Link(decision_id=d_noops.id, assumption_id=a_solo.id, weight=4),
        Link(decision_id=d_noops.id, upstream_decision_id=d_region.id, weight=3),
        Link(decision_id=d_annual.id, upstream_decision_id=d_region.id, weight=2),
        Link(decision_id=d_annual.id, assumption_id=a_smallteams.id, weight=3),
        Link(decision_id=d_analytics.id, assumption_id=a_credits.id, weight=4),
        Link(decision_id=d_analytics.id, assumption_id=a_solo.id, weight=1),
    ]
    session.add_all(links)

    session.add_all(
        [
            Tremor(
                assumption_id=a_residency.id,
                old_status=AssumptionStatus.HOLDS,
                new_status=AssumptionStatus.SHIFTED,
                note="A draft regulation proposes per-country storage for some "
                "categories of customer data. Not law yet — watching.",
            ),
            Tremor(
                assumption_id=a_credits.id,
                old_status=AssumptionStatus.SHIFTED,
                new_status=AssumptionStatus.BROKEN,
                note="Credit program discontinued for new renewals. Infra becomes "
                "a real monthly cost in eight weeks.",
            ),
        ]
    )
    session.commit()
