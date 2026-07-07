from datetime import datetime

from pydantic import BaseModel, Field

from app.models import AssumptionStatus, DecisionState, ReviewAction, SourceType


class AssumptionCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    statement: str = ""
    confidence: int = Field(default=70, ge=0, le=100)


class AssumptionUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    statement: str | None = None
    confidence: int | None = Field(default=None, ge=0, le=100)


class StatusChange(BaseModel):
    status: AssumptionStatus
    note: str = ""


class AssumptionRead(BaseModel):
    id: int
    title: str
    statement: str
    status: AssumptionStatus
    confidence: int
    dependent_count: int = 0
    created_at: datetime
    updated_at: datetime


class LinkSpec(BaseModel):
    source_type: SourceType
    source_id: int
    weight: int = Field(default=3, ge=1, le=5)


class LinkRead(BaseModel):
    id: int
    decision_id: int
    source_type: SourceType
    source_id: int
    weight: int
    absorbed: bool
    absorbed_note: str | None
    load: float = 0.0


class LinkUpdate(BaseModel):
    weight: int = Field(ge=1, le=5)


class DecisionCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    description: str = ""
    links: list[LinkSpec] = []


class DecisionUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    description: str | None = None


class DecisionRead(BaseModel):
    id: int
    title: str
    description: str
    state: DecisionState
    superseded_by_id: int | None
    stress: float = 0.0
    created_at: datetime
    updated_at: datetime


class AffectedDecision(BaseModel):
    id: int
    title: str
    stress: float


class StatusChangeResponse(BaseModel):
    assumption: AssumptionRead
    affected: list[AffectedDecision]


class ReviewCreate(BaseModel):
    action: ReviewAction
    note: str = ""
    new_title: str | None = Field(default=None, min_length=1, max_length=200)
    new_description: str | None = None


class ReviewRead(BaseModel):
    id: int
    decision_id: int
    action: ReviewAction
    note: str
    created_at: datetime


class TremorRead(BaseModel):
    id: int
    assumption_id: int
    assumption_title: str
    old_status: AssumptionStatus
    new_status: AssumptionStatus
    note: str
    created_at: datetime


class GraphResponse(BaseModel):
    assumptions: list[AssumptionRead]
    decisions: list[DecisionRead]
    links: list[LinkRead]
    tremors: list[TremorRead]
