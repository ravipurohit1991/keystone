import type {
  Assumption,
  AssumptionStatus,
  Decision,
  Graph,
  Link,
  LinkSpec,
  Review,
  ReviewAction,
  StatusChangeResponse,
} from "./types";

const BASE = "/api";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${BASE}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...init,
  });
  if (!response.ok) {
    let detail = `${response.status} ${response.statusText}`;
    try {
      const body = await response.json();
      if (typeof body.detail === "string") detail = body.detail;
    } catch {
      // keep the status text
    }
    throw new Error(detail);
  }
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export const api = {
  getGraph: () => request<Graph>("/graph"),
  loadDemo: () => request<Graph>("/demo", { method: "POST" }),

  createAssumption: (payload: { title: string; statement: string; confidence: number }) =>
    request<Assumption>("/assumptions", { method: "POST", body: JSON.stringify(payload) }),
  updateAssumption: (
    id: number,
    payload: Partial<{ title: string; statement: string; confidence: number }>,
  ) =>
    request<Assumption>(`/assumptions/${id}`, { method: "PATCH", body: JSON.stringify(payload) }),
  changeStatus: (id: number, payload: { status: AssumptionStatus; note: string }) =>
    request<StatusChangeResponse>(`/assumptions/${id}/status`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deleteAssumption: (id: number) => request<void>(`/assumptions/${id}`, { method: "DELETE" }),

  createDecision: (payload: { title: string; description: string; links: LinkSpec[] }) =>
    request<Decision>("/decisions", { method: "POST", body: JSON.stringify(payload) }),
  updateDecision: (id: number, payload: Partial<{ title: string; description: string }>) =>
    request<Decision>(`/decisions/${id}`, { method: "PATCH", body: JSON.stringify(payload) }),
  deleteDecision: (id: number) => request<void>(`/decisions/${id}`, { method: "DELETE" }),
  addLink: (decisionId: number, spec: LinkSpec) =>
    request<Link>(`/decisions/${decisionId}/links`, { method: "POST", body: JSON.stringify(spec) }),
  reviewDecision: (
    decisionId: number,
    payload: { action: ReviewAction; note: string; new_title?: string; new_description?: string },
  ) =>
    request<Decision>(`/decisions/${decisionId}/reviews`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  listReviews: (decisionId: number) => request<Review[]>(`/decisions/${decisionId}/reviews`),

  updateLink: (linkId: number, weight: number) =>
    request<Link>(`/links/${linkId}`, { method: "PATCH", body: JSON.stringify({ weight }) }),
  deleteLink: (linkId: number) => request<void>(`/links/${linkId}`, { method: "DELETE" }),
};
