export type AssumptionStatus = "holds" | "shifted" | "broken";
export type DecisionState = "active" | "superseded";
export type SourceType = "assumption" | "decision";
export type ReviewAction = "reaffirm" | "revise";

export interface Assumption {
  id: number;
  title: string;
  statement: string;
  status: AssumptionStatus;
  confidence: number;
  dependent_count: number;
  created_at: string;
  updated_at: string;
}

export interface Decision {
  id: number;
  title: string;
  description: string;
  state: DecisionState;
  superseded_by_id: number | null;
  stress: number;
  created_at: string;
  updated_at: string;
}

export interface Link {
  id: number;
  decision_id: number;
  source_type: SourceType;
  source_id: number;
  weight: number;
  absorbed: boolean;
  absorbed_note: string | null;
  load: number;
}

export interface Tremor {
  id: number;
  assumption_id: number;
  assumption_title: string;
  old_status: AssumptionStatus;
  new_status: AssumptionStatus;
  note: string;
  created_at: string;
}

export interface Graph {
  assumptions: Assumption[];
  decisions: Decision[];
  links: Link[];
  tremors: Tremor[];
}

export interface AffectedDecision {
  id: number;
  title: string;
  stress: number;
}

export interface StatusChangeResponse {
  assumption: Assumption;
  affected: AffectedDecision[];
}

export interface Review {
  id: number;
  decision_id: number;
  action: ReviewAction;
  note: string;
  created_at: string;
}

export interface LinkSpec {
  source_type: SourceType;
  source_id: number;
  weight: number;
}
