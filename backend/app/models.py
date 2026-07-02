from datetime import UTC, datetime
from enum import StrEnum

from sqlmodel import Field, SQLModel


def utcnow() -> datetime:
    return datetime.now(UTC)


class AssumptionStatus(StrEnum):
    HOLDS = "holds"
    SHIFTED = "shifted"
    BROKEN = "broken"


class DecisionState(StrEnum):
    ACTIVE = "active"
    SUPERSEDED = "superseded"


class SourceType(StrEnum):
    ASSUMPTION = "assumption"
    DECISION = "decision"


class ReviewAction(StrEnum):
    REAFFIRM = "reaffirm"
    REVISE = "revise"


class Assumption(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    title: str = Field(index=True)
    statement: str = ""
    status: AssumptionStatus = AssumptionStatus.HOLDS
    confidence: int = Field(default=70, ge=0, le=100)
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)


class Decision(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    title: str = Field(index=True)
    description: str = ""
    state: DecisionState = DecisionState.ACTIVE
    superseded_by_id: int | None = Field(default=None, foreign_key="decision.id")
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)


class Link(SQLModel, table=True):
    """A load-bearing dependency: `decision_id` rests on an assumption or an upstream decision.

    Exactly one of `assumption_id` / `upstream_decision_id` is set. An absorbed link
    no longer contributes stress: the user has consciously accepted the shift.
    """

    id: int | None = Field(default=None, primary_key=True)
    decision_id: int = Field(foreign_key="decision.id", index=True)
    assumption_id: int | None = Field(default=None, foreign_key="assumption.id", index=True)
    upstream_decision_id: int | None = Field(default=None, foreign_key="decision.id", index=True)
    weight: int = Field(default=3, ge=1, le=5)
    absorbed: bool = False
    absorbed_note: str | None = None
    created_at: datetime = Field(default_factory=utcnow)

    @property
    def source_type(self) -> SourceType:
        return SourceType.ASSUMPTION if self.assumption_id is not None else SourceType.DECISION

    @property
    def source_id(self) -> int:
        source = self.assumption_id if self.assumption_id is not None else self.upstream_decision_id
        assert source is not None
        return source


class Tremor(SQLModel, table=True):
    """A recorded status change on an assumption — the event that propagates stress."""

    id: int | None = Field(default=None, primary_key=True)
    assumption_id: int = Field(foreign_key="assumption.id", index=True)
    old_status: AssumptionStatus
    new_status: AssumptionStatus
    note: str = ""
    created_at: datetime = Field(default_factory=utcnow)


class Review(SQLModel, table=True):
    """A user response to stress on a decision: reaffirm it or revise (supersede) it."""

    id: int | None = Field(default=None, primary_key=True)
    decision_id: int = Field(foreign_key="decision.id", index=True)
    action: ReviewAction
    note: str = ""
    created_at: datetime = Field(default_factory=utcnow)
