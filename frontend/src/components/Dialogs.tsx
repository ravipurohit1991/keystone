import {
  Button,
  Dialog,
  DialogActions,
  DialogBody,
  DialogContent,
  DialogSurface,
  DialogTitle,
  Dropdown,
  Field,
  Input,
  Option,
  Slider,
  SpinButton,
  Textarea,
} from "@fluentui/react-components";
import { DismissRegular } from "@fluentui/react-icons";
import { useState } from "react";

import { api } from "../api/client";
import type { Decision, Graph, LinkSpec, ReviewAction } from "../api/types";
import { useGraphMutation } from "../hooks/useKeystone";
import type { Selection } from "./StructureCanvas";

function ErrorText({ message }: { message: string | undefined }) {
  if (!message) return null;
  return <p style={{ color: "#F1707B", fontSize: 12.5, margin: "6px 0 0" }}>{message}</p>;
}

export function NewAssumptionDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [title, setTitle] = useState("");
  const [statement, setStatement] = useState("");
  const [confidence, setConfidence] = useState(70);
  const create = useGraphMutation(api.createAssumption, () => {
    setTitle("");
    setStatement("");
    setConfidence(70);
    onClose();
  });

  return (
    <Dialog open={open} onOpenChange={(_, data) => !data.open && onClose()}>
      <DialogSurface>
        <DialogBody>
          <DialogTitle>Lay a foundation</DialogTitle>
          <DialogContent>
            <Field label="What do you believe?" required>
              <Input
                value={title}
                onChange={(_, data) => setTitle(data.value)}
                placeholder="e.g. Rent stays flat next year"
              />
            </Field>
            <Field label="Why do you believe it? (statement)" style={{ marginTop: 12 }}>
              <Textarea
                value={statement}
                onChange={(_, data) => setStatement(data.value)}
                rows={3}
                placeholder="Evidence, source, reasoning — future you will want this."
              />
            </Field>
            <Field label={`Confidence: ${confidence}%`} style={{ marginTop: 12 }}>
              <Slider
                min={0}
                max={100}
                step={5}
                value={confidence}
                onChange={(_, data) => setConfidence(data.value)}
              />
            </Field>
            <ErrorText message={create.error?.message} />
          </DialogContent>
          <DialogActions>
            <Button appearance="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button
              appearance="primary"
              disabled={!title.trim() || create.isPending}
              onClick={() => create.mutate({ title: title.trim(), statement, confidence })}
            >
              Lay foundation
            </Button>
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  );
}

interface FoundationDraft extends LinkSpec {
  label: string;
}

export function NewDecisionDialog({
  open,
  onClose,
  graph,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  graph: Graph;
  onCreated: (selection: Selection) => void;
}) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [foundations, setFoundations] = useState<FoundationDraft[]>([]);
  const create = useGraphMutation(api.createDecision, (decision) => {
    setTitle("");
    setDescription("");
    setFoundations([]);
    onClose();
    onCreated({ kind: "decision", id: decision.id });
  });

  const taken = new Set(foundations.map((f) => `${f.source_type}-${f.source_id}`));
  const options = [
    ...graph.assumptions.map((a) => ({
      key: `assumption-${a.id}`,
      label: a.title,
      group: "Assumption",
    })),
    ...graph.decisions
      .filter((d) => d.state === "active")
      .map((d) => ({ key: `decision-${d.id}`, label: d.title, group: "Decision" })),
  ].filter((option) => !taken.has(option.key));

  const addFoundation = (key: string | undefined) => {
    if (!key) return;
    const option = options.find((o) => o.key === key);
    if (!option) return;
    const [sourceType, idText] = key.split("-");
    setFoundations((current) => [
      ...current,
      {
        source_type: sourceType as LinkSpec["source_type"],
        source_id: Number(idText),
        weight: 3,
        label: option.label,
      },
    ]);
  };

  return (
    <Dialog open={open} onOpenChange={(_, data) => !data.open && onClose()}>
      <DialogSurface>
        <DialogBody>
          <DialogTitle>Build a decision</DialogTitle>
          <DialogContent>
            <Field label="What did you decide?" required>
              <Input
                value={title}
                onChange={(_, data) => setTitle(data.value)}
                placeholder="e.g. Use SQLite in production"
              />
            </Field>
            <Field label="Context (description)" style={{ marginTop: 12 }}>
              <Textarea
                value={description}
                onChange={(_, data) => setDescription(data.value)}
                rows={3}
                placeholder="What was the situation, what were the alternatives?"
              />
            </Field>
            <Field
              label="What does it rest on?"
              hint="Pick the assumptions (or earlier decisions) this one is built on, and how load-bearing each is (1–5)."
              style={{ marginTop: 12 }}
            >
              <Dropdown
                placeholder="Add a foundation…"
                value=""
                selectedOptions={[]}
                onOptionSelect={(_, data) => addFoundation(data.optionValue)}
              >
                {options.map((option) => (
                  <Option key={option.key} value={option.key} text={option.label}>
                    {`${option.group}: ${option.label}`}
                  </Option>
                ))}
              </Dropdown>
            </Field>
            <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 10 }}>
              {foundations.map((foundation, index) => (
                <div key={`${foundation.source_type}-${foundation.source_id}`} className="dep-row">
                  <span style={{ flex: 1, color: "#DCE7F7", fontSize: 12.5 }}>
                    <span className="mono-label" style={{ color: "#7E94B5", marginRight: 6 }}>
                      {foundation.source_type === "assumption" ? "ASM" : "DEC"}
                    </span>
                    {foundation.label}
                  </span>
                  <SpinButton
                    style={{ width: 64 }}
                    min={1}
                    max={5}
                    value={foundation.weight}
                    onChange={(_, data) => {
                      const weight = Math.min(5, Math.max(1, data.value ?? foundation.weight));
                      setFoundations((current) =>
                        current.map((f, i) => (i === index ? { ...f, weight } : f)),
                      );
                    }}
                  />
                  <Button
                    appearance="subtle"
                    size="small"
                    icon={<DismissRegular />}
                    onClick={() =>
                      setFoundations((current) => current.filter((_, i) => i !== index))
                    }
                  />
                </div>
              ))}
            </div>
            <ErrorText message={create.error?.message} />
          </DialogContent>
          <DialogActions>
            <Button appearance="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button
              appearance="primary"
              disabled={!title.trim() || create.isPending}
              onClick={() =>
                create.mutate({
                  title: title.trim(),
                  description,
                  links: foundations.map(({ source_type, source_id, weight }) => ({
                    source_type,
                    source_id,
                    weight,
                  })),
                })
              }
            >
              Build decision
            </Button>
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  );
}

export function ReviewDialog({
  decision,
  mode,
  onClose,
  onDone,
}: {
  decision: Decision;
  mode: ReviewAction;
  onClose: () => void;
  onDone: (selection: Selection) => void;
}) {
  const [note, setNote] = useState("");
  const [newTitle, setNewTitle] = useState(decision.title);
  const [newDescription, setNewDescription] = useState(decision.description);
  const review = useGraphMutation(
    (payload: {
      action: ReviewAction;
      note: string;
      new_title?: string;
      new_description?: string;
    }) => api.reviewDecision(decision.id, payload),
    (result) => {
      onClose();
      onDone({ kind: "decision", id: result.id });
    },
  );

  const reaffirm = mode === "reaffirm";
  return (
    <Dialog open onOpenChange={(_, data) => !data.open && onClose()}>
      <DialogSurface>
        <DialogBody>
          <DialogTitle>{reaffirm ? "Reaffirm this decision" : "Rebuild this decision"}</DialogTitle>
          <DialogContent>
            <p style={{ color: "#A9BCD8", fontSize: 13, lineHeight: 1.55, marginTop: 0 }}>
              {reaffirm
                ? "You re-examined the decision in light of what shifted, and it still stands. The current stress is absorbed into the structure and stops counting against it."
                : "The old decision is retired and kept for the record. A new decision takes its place, resting only on the foundations that still hold."}
            </p>
            {!reaffirm && (
              <>
                <Field label="New decision" required>
                  <Input value={newTitle} onChange={(_, data) => setNewTitle(data.value)} />
                </Field>
                <Field label="Context" style={{ marginTop: 12 }}>
                  <Textarea
                    value={newDescription}
                    onChange={(_, data) => setNewDescription(data.value)}
                    rows={3}
                  />
                </Field>
              </>
            )}
            <Field
              label={reaffirm ? "Why does it still stand?" : "Why the change?"}
              style={{ marginTop: 12 }}
            >
              <Textarea value={note} onChange={(_, data) => setNote(data.value)} rows={3} />
            </Field>
            <ErrorText message={review.error?.message} />
          </DialogContent>
          <DialogActions>
            <Button appearance="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button
              appearance="primary"
              disabled={review.isPending || (!reaffirm && !newTitle.trim())}
              onClick={() =>
                review.mutate(
                  reaffirm
                    ? { action: "reaffirm", note }
                    : {
                        action: "revise",
                        note,
                        new_title: newTitle.trim(),
                        new_description: newDescription,
                      },
                )
              }
            >
              {reaffirm ? "Absorb the stress" : "Rebuild"}
            </Button>
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  );
}
