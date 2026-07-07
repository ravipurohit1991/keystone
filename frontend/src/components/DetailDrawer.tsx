import {
  Button,
  DrawerBody,
  DrawerHeader,
  DrawerHeaderTitle,
  Dropdown,
  Field,
  Input,
  Option,
  OverlayDrawer,
  Slider,
  SpinButton,
  Textarea,
  Tooltip,
} from "@fluentui/react-components";
import { DismissRegular } from "@fluentui/react-icons";
import { useState } from "react";

import { api } from "../api/client";
import type {
  AffectedDecision,
  Assumption,
  AssumptionStatus,
  Decision,
  Graph,
  LinkSpec,
  ReviewAction,
} from "../api/types";
import { useGraphMutation, useReviews } from "../hooks/useKeystone";
import { percent, timeAgo } from "../lib/utils";
import { palette, statusColor, stressColor } from "../theme";
import { ReviewDialog } from "./Dialogs";
import type { Selection } from "./StructureCanvas";

interface Props {
  graph: Graph;
  selection: Selection | null;
  onClose: () => void;
  onSelect: (selection: Selection) => void;
  onTremor: (affected: AffectedDecision[]) => void;
}

export function DetailDrawer({ graph, selection, onClose, onSelect, onTremor }: Props) {
  const assumption =
    selection?.kind === "assumption"
      ? graph.assumptions.find((a) => a.id === selection.id)
      : undefined;
  const decision =
    selection?.kind === "decision" ? graph.decisions.find((d) => d.id === selection.id) : undefined;

  return (
    <OverlayDrawer
      open={selection !== null && (assumption !== undefined || decision !== undefined)}
      onOpenChange={(_, data) => !data.open && onClose()}
      position="end"
      modalType="non-modal"
      style={{ width: 430 }}
    >
      <DrawerHeader>
        <DrawerHeaderTitle
          action={<Button appearance="subtle" icon={<DismissRegular />} onClick={onClose} />}
        >
          <span className="mono-label" style={{ color: "#7E94B5", letterSpacing: "0.24em" }}>
            {assumption ? "ASSUMPTION" : "DECISION"}
          </span>
        </DrawerHeaderTitle>
      </DrawerHeader>
      <DrawerBody>
        {assumption && (
          <AssumptionDetail
            key={`assumption-${assumption.id}`}
            assumption={assumption}
            graph={graph}
            onClose={onClose}
            onSelect={onSelect}
            onTremor={onTremor}
          />
        )}
        {decision && (
          <DecisionDetail
            key={`decision-${decision.id}`}
            decision={decision}
            graph={graph}
            onClose={onClose}
            onSelect={onSelect}
          />
        )}
      </DrawerBody>
    </OverlayDrawer>
  );
}

function DangerDelete({
  label,
  onDelete,
  pending,
}: {
  label: string;
  onDelete: () => void;
  pending: boolean;
}) {
  const [confirming, setConfirming] = useState(false);
  return (
    <div className="detail-section" style={{ borderBottom: "none" }}>
      {confirming ? (
        <div style={{ display: "flex", gap: 8 }}>
          <Button
            appearance="primary"
            style={{ background: palette.danger }}
            onClick={onDelete}
            disabled={pending}
          >
            Yes, demolish it
          </Button>
          <Button appearance="secondary" onClick={() => setConfirming(false)}>
            Keep it
          </Button>
        </div>
      ) : (
        <Button
          appearance="subtle"
          style={{ color: palette.danger }}
          onClick={() => setConfirming(true)}
        >
          {label}
        </Button>
      )}
    </div>
  );
}

const STATUS_OPTIONS: { value: AssumptionStatus; label: string; hint: string }[] = [
  { value: "holds", label: "Holds", hint: "Still true as far as you know" },
  { value: "shifted", label: "Shifted", hint: "Partially moved — worth watching" },
  { value: "broken", label: "Broken", hint: "No longer true" },
];

function AssumptionDetail({
  assumption,
  graph,
  onClose,
  onSelect,
  onTremor,
}: {
  assumption: Assumption;
  graph: Graph;
  onClose: () => void;
  onSelect: (selection: Selection) => void;
  onTremor: (affected: AffectedDecision[]) => void;
}) {
  const [title, setTitle] = useState(assumption.title);
  const [statement, setStatement] = useState(assumption.statement);
  const [confidence, setConfidence] = useState(assumption.confidence);
  const [pendingStatus, setPendingStatus] = useState<AssumptionStatus | null>(null);
  const [tremorNote, setTremorNote] = useState("");
  const [lastAffected, setLastAffected] = useState<AffectedDecision[] | null>(null);

  const save = useGraphMutation(
    (payload: { title: string; statement: string; confidence: number }) =>
      api.updateAssumption(assumption.id, payload),
  );
  const changeStatus = useGraphMutation(
    (payload: { status: AssumptionStatus; note: string }) =>
      api.changeStatus(assumption.id, payload),
    (result) => {
      setPendingStatus(null);
      setTremorNote("");
      setLastAffected(result.affected);
      onTremor(result.affected);
    },
  );
  const remove = useGraphMutation(() => api.deleteAssumption(assumption.id), onClose);

  const dirty =
    title !== assumption.title ||
    statement !== assumption.statement ||
    confidence !== assumption.confidence;
  const dependents = graph.links
    .filter((link) => link.source_type === "assumption" && link.source_id === assumption.id)
    .map((link) => graph.decisions.find((d) => d.id === link.decision_id))
    .filter((d): d is Decision => d !== undefined);

  return (
    <div>
      <div className="detail-section">
        <span className="mono-label" style={{ color: "#7E94B5" }}>
          STATUS — mark what reality did to this belief
        </span>
        <div style={{ display: "flex", gap: 6 }}>
          {STATUS_OPTIONS.map((option) => {
            const current = assumption.status === option.value;
            const chosen = (pendingStatus ?? assumption.status) === option.value;
            return (
              <Tooltip key={option.value} content={option.hint} relationship="description">
                <Button
                  appearance={chosen ? "primary" : "secondary"}
                  size="small"
                  style={
                    chosen
                      ? { background: statusColor[option.value], color: "#0B1220", fontWeight: 700 }
                      : undefined
                  }
                  onClick={() => setPendingStatus(current ? null : option.value)}
                >
                  {option.label}
                </Button>
              </Tooltip>
            );
          })}
        </div>
        {pendingStatus && pendingStatus !== assumption.status && (
          <>
            <Field label="What happened? (recorded in the tremor log)">
              <Textarea
                value={tremorNote}
                onChange={(_, data) => setTremorNote(data.value)}
                rows={2}
                placeholder="e.g. Landlord announced a 12% raise starting March"
              />
            </Field>
            <div style={{ display: "flex", gap: 8 }}>
              <Button
                appearance="primary"
                disabled={changeStatus.isPending}
                onClick={() => changeStatus.mutate({ status: pendingStatus, note: tremorNote })}
              >
                Record tremor
              </Button>
              <Button appearance="secondary" onClick={() => setPendingStatus(null)}>
                Cancel
              </Button>
            </div>
          </>
        )}
        {lastAffected && (
          <div style={{ marginTop: 4 }}>
            <span className="mono-label" style={{ color: palette.warn }}>
              {lastAffected.length === 0
                ? "NO DECISIONS AFFECTED"
                : `STRESS PROPAGATED TO ${lastAffected.length} DECISION${lastAffected.length > 1 ? "S" : ""}`}
            </span>
            {lastAffected.map((affected) => (
              <div
                key={affected.id}
                className="dep-row"
                style={{ marginTop: 6, cursor: "pointer" }}
                onClick={() => onSelect({ kind: "decision", id: affected.id })}
              >
                <span style={{ flex: 1, color: "#DCE7F7", fontSize: 12.5 }}>{affected.title}</span>
                <span
                  className="mono-label"
                  style={{ color: stressColor(affected.stress), fontWeight: 700 }}
                >
                  {percent(affected.stress)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="detail-section">
        <Field label="Belief">
          <Input value={title} onChange={(_, data) => setTitle(data.value)} />
        </Field>
        <Field label="Statement">
          <Textarea value={statement} onChange={(_, data) => setStatement(data.value)} rows={3} />
        </Field>
        <Field label={`Confidence: ${confidence}%`}>
          <Slider
            min={0}
            max={100}
            step={5}
            value={confidence}
            onChange={(_, data) => setConfidence(data.value)}
          />
        </Field>
        {dirty && (
          <Button
            appearance="primary"
            disabled={save.isPending || !title.trim()}
            onClick={() => save.mutate({ title: title.trim(), statement, confidence })}
          >
            Save changes
          </Button>
        )}
      </div>

      <div className="detail-section">
        <span className="mono-label" style={{ color: "#7E94B5" }}>
          {dependents.length
            ? `LOAD-BEARING FOR ${dependents.length} DECISION${dependents.length > 1 ? "S" : ""}`
            : "NOTHING RESTS ON THIS YET"}
        </span>
        {dependents.map((dependent) => (
          <div
            key={dependent.id}
            className="dep-row"
            style={{ cursor: "pointer" }}
            onClick={() => onSelect({ kind: "decision", id: dependent.id })}
          >
            <span style={{ flex: 1, color: "#DCE7F7", fontSize: 12.5 }}>{dependent.title}</span>
            <span
              className="mono-label"
              style={{ color: stressColor(dependent.stress), fontWeight: 700 }}
            >
              {percent(dependent.stress)}
            </span>
          </div>
        ))}
      </div>

      <DangerDelete
        label="Demolish this foundation"
        onDelete={() => remove.mutate(undefined as never)}
        pending={remove.isPending}
      />
    </div>
  );
}

function DecisionDetail({
  decision,
  graph,
  onClose,
  onSelect,
}: {
  decision: Decision;
  graph: Graph;
  onClose: () => void;
  onSelect: (selection: Selection) => void;
}) {
  const [title, setTitle] = useState(decision.title);
  const [description, setDescription] = useState(decision.description);
  const [reviewMode, setReviewMode] = useState<ReviewAction | null>(null);
  const [linkError, setLinkError] = useState<string | null>(null);

  const save = useGraphMutation((payload: { title: string; description: string }) =>
    api.updateDecision(decision.id, payload),
  );
  const remove = useGraphMutation(() => api.deleteDecision(decision.id), onClose);
  const addLink = useGraphMutation(
    (spec: LinkSpec) => api.addLink(decision.id, spec),
    () => setLinkError(null),
  );
  const updateLink = useGraphMutation((args: { linkId: number; weight: number }) =>
    api.updateLink(args.linkId, args.weight),
  );
  const removeLink = useGraphMutation((linkId: number) => api.deleteLink(linkId));
  const reviews = useReviews(decision.id);

  const dirty = title !== decision.title || description !== decision.description;
  const ownLinks = graph.links.filter((link) => link.decision_id === decision.id);
  const successor = decision.superseded_by_id
    ? graph.decisions.find((d) => d.id === decision.superseded_by_id)
    : undefined;

  const taken = new Set(ownLinks.map((link) => `${link.source_type}-${link.source_id}`));
  const candidates = [
    ...graph.assumptions.map((a) => ({
      key: `assumption-${a.id}`,
      label: a.title,
      group: "Assumption",
    })),
    ...graph.decisions
      .filter((d) => d.state === "active" && d.id !== decision.id)
      .map((d) => ({ key: `decision-${d.id}`, label: d.title, group: "Decision" })),
  ].filter((candidate) => !taken.has(candidate.key));

  const sourceLabel = (link: (typeof ownLinks)[number]) =>
    link.source_type === "assumption"
      ? (graph.assumptions.find((a) => a.id === link.source_id)?.title ?? "(missing)")
      : (graph.decisions.find((d) => d.id === link.source_id)?.title ?? "(missing)");

  const sourceState = (link: (typeof ownLinks)[number]) => {
    if (link.source_type === "assumption") {
      const status = graph.assumptions.find((a) => a.id === link.source_id)?.status ?? "holds";
      return { text: status.toUpperCase(), color: statusColor[status] };
    }
    const stress = graph.decisions.find((d) => d.id === link.source_id)?.stress ?? 0;
    return { text: percent(stress), color: stressColor(stress) };
  };

  // Total weight across this decision's foundations (absorbed links still
  // count toward the denominator — they were once load-bearing).
  const totalWeight = ownLinks.reduce((sum, link) => sum + link.weight, 0);
  // The bar is normalised against the total weight, so its width is
  // Σ load / Σ weight = the decision's stress. Each segment is
  // load / totalWeight, with a colour pulled from the source.
  const breakdown = ownLinks
    .filter((link) => link.load > 0)
    .map((link) => {
      const state = sourceState(link);
      return {
        link,
        widthPct: totalWeight > 0 ? (link.load / totalWeight) * 100 : 0,
        color: state.color,
      };
    });

  return (
    <div>
      {decision.state === "superseded" && (
        <div className="detail-section">
          <span className="mono-label" style={{ color: palette.warn }}>
            SUPERSEDED — kept for the record
          </span>
          {successor && (
            <Button
              appearance="secondary"
              onClick={() => onSelect({ kind: "decision", id: successor.id })}
            >
              Go to its replacement: {successor.title}
            </Button>
          )}
        </div>
      )}

      <div className="detail-section">
        <div style={{ display: "flex", alignItems: "baseline", gap: 10 }}>
          <span
            style={{
              fontSize: 26,
              fontWeight: 700,
              color: stressColor(decision.stress),
              fontFamily: "var(--ks-mono)",
            }}
          >
            {percent(decision.stress)}
          </span>
          <span className="mono-label" style={{ color: "#7E94B5" }}>
            STRUCTURAL STRESS
          </span>
        </div>
        <div className="stress-meter" style={{ height: 7 }}>
          <div
            style={{ width: `${decision.stress * 100}%`, background: stressColor(decision.stress) }}
          />
        </div>
        {breakdown.length > 1 && (
          <Tooltip
            content="Where the stress is coming from. Each colored segment is one foundation's share of this decision's total stress."
            relationship="description"
          >
            <div
              className="stress-meter"
              style={{ height: 5, marginTop: 4, display: "flex", overflow: "hidden" }}
              aria-label="stress breakdown by foundation"
            >
              {breakdown.map((segment) => (
                <div
                  key={segment.link.id}
                  style={{
                    width: `${segment.widthPct}%`,
                    background: segment.color,
                    opacity: 0.85,
                  }}
                />
              ))}
            </div>
          </Tooltip>
        )}
        {decision.stress > 0 && decision.state === "active" && (
          <div style={{ display: "flex", gap: 8, marginTop: 6 }}>
            <Tooltip
              content="Re-examined and it still stands: absorb the current shifts so they stop counting as stress."
              relationship="description"
            >
              <Button appearance="secondary" onClick={() => setReviewMode("reaffirm")}>
                Reaffirm
              </Button>
            </Tooltip>
            <Tooltip
              content="Retire this decision and build a replacement on the foundations that still hold."
              relationship="description"
            >
              <Button appearance="primary" onClick={() => setReviewMode("revise")}>
                Rebuild
              </Button>
            </Tooltip>
          </div>
        )}
      </div>

      <div className="detail-section">
        <Field label="Decision">
          <Input value={title} onChange={(_, data) => setTitle(data.value)} />
        </Field>
        <Field label="Context">
          <Textarea
            value={description}
            onChange={(_, data) => setDescription(data.value)}
            rows={3}
          />
        </Field>
        {dirty && (
          <Button
            appearance="primary"
            disabled={save.isPending || !title.trim()}
            onClick={() => save.mutate({ title: title.trim(), description })}
          >
            Save changes
          </Button>
        )}
      </div>

      <div className="detail-section">
        <span className="mono-label" style={{ color: "#7E94B5" }}>
          FOUNDATIONS — what this decision rests on
        </span>
        {ownLinks.length === 0 && (
          <p style={{ color: "#7E94B5", fontSize: 12.5, margin: 0 }}>
            Nothing yet. A decision with no foundations feels safe — until you find out what it was
            actually resting on.
          </p>
        )}
        {ownLinks.map((link) => {
          const state = sourceState(link);
          // share = load / Σ weights = this link's slice of the decision's stress.
          const share = totalWeight > 0 ? link.load / totalWeight : 0;
          return (
            <div key={link.id} className="dep-row">
              <div style={{ flex: 1, minWidth: 0 }}>
                <div
                  style={{ color: "#DCE7F7", fontSize: 12.5, cursor: "pointer" }}
                  onClick={() =>
                    onSelect({
                      kind: link.source_type === "assumption" ? "assumption" : "decision",
                      id: link.source_id,
                    })
                  }
                >
                  {sourceLabel(link)}
                </div>
                <div className="mono-label">
                  <span style={{ color: state.color }}>{state.text}</span>
                  {decision.stress > 0 && !link.absorbed && share > 0 && (
                    <Tooltip
                      content={`This foundation contributes ${percent(share)} of the total stress (load ${link.load.toFixed(2)} on a total weight of ${totalWeight}).`}
                      relationship="description"
                    >
                      <span style={{ color: state.color, marginLeft: 6 }}>
                        · {percent(share)} OF STRESS
                      </span>
                    </Tooltip>
                  )}
                  {link.absorbed && (
                    <Tooltip content={link.absorbed_note ?? "Absorbed"} relationship="description">
                      <span style={{ color: palette.edgeAbsorbed }}> · ABSORBED</span>
                    </Tooltip>
                  )}
                </div>
              </div>
              <Tooltip content="How load-bearing (1–5)" relationship="description">
                <SpinButton
                  style={{ width: 64 }}
                  min={1}
                  max={5}
                  value={link.weight}
                  onChange={(_, data) => {
                    const weight = data.value;
                    if (weight != null && weight >= 1 && weight <= 5 && weight !== link.weight) {
                      updateLink.mutate({ linkId: link.id, weight });
                    }
                  }}
                />
              </Tooltip>
              <Button
                appearance="subtle"
                size="small"
                icon={<DismissRegular />}
                onClick={() => removeLink.mutate(link.id)}
              />
            </div>
          );
        })}
        {candidates.length > 0 && decision.state === "active" && (
          <Dropdown
            placeholder="Rest it on something…"
            value=""
            selectedOptions={[]}
            onOptionSelect={(_, data) => {
              if (!data.optionValue) return;
              const [sourceType, idText] = data.optionValue.split("-");
              addLink.mutate({
                source_type: sourceType as LinkSpec["source_type"],
                source_id: Number(idText),
                weight: 3,
              });
            }}
          >
            {candidates.map((candidate) => (
              <Option key={candidate.key} value={candidate.key} text={candidate.label}>
                {`${candidate.group}: ${candidate.label}`}
              </Option>
            ))}
          </Dropdown>
        )}
        {(linkError ?? addLink.error?.message) && (
          <p style={{ color: palette.danger, fontSize: 12.5, margin: 0 }}>
            {linkError ?? addLink.error?.message}
          </p>
        )}
      </div>

      {reviews.data && reviews.data.length > 0 && (
        <div className="detail-section">
          <span className="mono-label" style={{ color: "#7E94B5" }}>
            REVIEW HISTORY
          </span>
          {reviews.data.map((review) => (
            <div key={review.id} style={{ fontSize: 12.5 }}>
              <span
                className="mono-label"
                style={{ color: review.action === "reaffirm" ? palette.ok : palette.warn }}
              >
                {review.action.toUpperCase()}
              </span>
              <span className="mono-label" style={{ color: "#7E94B5" }}>
                {" "}
                · {timeAgo(review.created_at)}
              </span>
              {review.note && <div style={{ color: "#A9BCD8", marginTop: 2 }}>{review.note}</div>}
            </div>
          ))}
        </div>
      )}

      <DangerDelete
        label="Demolish this decision"
        onDelete={() => remove.mutate(undefined as never)}
        pending={remove.isPending}
      />

      {reviewMode && (
        <ReviewDialog
          decision={decision}
          mode={reviewMode}
          onClose={() => setReviewMode(null)}
          onDone={onSelect}
        />
      )}
    </div>
  );
}
