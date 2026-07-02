import { FluentProvider, Spinner } from "@fluentui/react-components";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";

import { api } from "./api/client";
import type { AffectedDecision } from "./api/types";
import { DetailDrawer } from "./components/DetailDrawer";
import { NewAssumptionDialog, NewDecisionDialog } from "./components/Dialogs";
import { EmptyState } from "./components/EmptyState";
import { SidePanel } from "./components/SidePanel";
import { StructureCanvas } from "./components/StructureCanvas";
import type { Selection } from "./components/StructureCanvas";
import { TopBar } from "./components/TopBar";
import { useGraph, useGraphMutation } from "./hooks/useKeystone";
import { keystoneTheme } from "./theme";

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } },
});

function Workspace() {
  const { data: graph, isLoading, isError, error } = useGraph();
  const [selection, setSelection] = useState<Selection | null>(null);
  const [showSuperseded, setShowSuperseded] = useState(false);
  const [fitSignal, setFitSignal] = useState(0);
  const [dialog, setDialog] = useState<"assumption" | "decision" | null>(null);
  const [affectedIds, setAffectedIds] = useState<Set<number>>(new Set());
  const affectedTimer = useRef<number | null>(null);

  const demo = useGraphMutation(api.loadDemo, () => setFitSignal((s) => s + 1));

  const flashAffected = (affected: AffectedDecision[]) => {
    if (affectedTimer.current !== null) window.clearTimeout(affectedTimer.current);
    setAffectedIds(new Set(affected.map((a) => a.id)));
    affectedTimer.current = window.setTimeout(() => setAffectedIds(new Set()), 4500);
  };

  // Drop the selection if the selected node no longer exists (deleted / superseded+hidden).
  useEffect(() => {
    if (!graph || !selection) return;
    const exists =
      selection.kind === "assumption"
        ? graph.assumptions.some((a) => a.id === selection.id)
        : graph.decisions.some((d) => d.id === selection.id);
    if (!exists) setSelection(null);
  }, [graph, selection]);

  if (isLoading) {
    return (
      <div style={{ display: "flex", flex: 1, alignItems: "center", justifyContent: "center" }}>
        <Spinner label="Surveying the structure…" />
      </div>
    );
  }
  if (isError || !graph) {
    return (
      <div style={{ display: "flex", flex: 1, alignItems: "center", justifyContent: "center" }}>
        <div className="empty-card">
          <h2 style={{ color: "#DCE7F7", marginTop: 0 }}>Backend unreachable</h2>
          <p style={{ color: "#A9BCD8", fontSize: 13.5 }}>
            {error instanceof Error ? error.message : "Unknown error"} — is the API running on port
            8000?
          </p>
        </div>
      </div>
    );
  }

  const activeDecisions = graph.decisions.filter((d) => d.state === "active");
  const integrity = activeDecisions.length
    ? 1 - activeDecisions.reduce((sum, d) => sum + d.stress, 0) / activeDecisions.length
    : null;
  const supersededCount = graph.decisions.length - activeDecisions.length;
  const empty = graph.assumptions.length === 0 && graph.decisions.length === 0;

  return (
    <>
      <TopBar
        integrity={integrity}
        supersededCount={supersededCount}
        showSuperseded={showSuperseded}
        onToggleSuperseded={setShowSuperseded}
        onFit={() => setFitSignal((s) => s + 1)}
        onNewAssumption={() => setDialog("assumption")}
        onNewDecision={() => setDialog("decision")}
      />
      <main className="app-main">
        <div style={{ position: "relative", flex: 1, minWidth: 0, display: "flex" }}>
          <StructureCanvas
            graph={graph}
            selection={selection}
            onSelect={setSelection}
            showSuperseded={showSuperseded}
            affectedIds={affectedIds}
            fitSignal={fitSignal}
          />
          {empty && (
            <EmptyState
              onLoadDemo={() => demo.mutate(undefined as never)}
              demoLoading={demo.isPending}
              onNewAssumption={() => setDialog("assumption")}
            />
          )}
        </div>
        <SidePanel graph={graph} onSelect={setSelection} />
      </main>
      <DetailDrawer
        graph={graph}
        selection={selection}
        onClose={() => setSelection(null)}
        onSelect={setSelection}
        onTremor={flashAffected}
      />
      <NewAssumptionDialog open={dialog === "assumption"} onClose={() => setDialog(null)} />
      <NewDecisionDialog
        open={dialog === "decision"}
        onClose={() => setDialog(null)}
        graph={graph}
        onCreated={setSelection}
      />
    </>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      {/* Layout classes must not go on FluentProvider itself: its className is
          cloned onto portal mount nodes, which would blow them up into an
          opaque full-screen sheet. Height goes on style; layout on an inner div. */}
      <FluentProvider theme={keystoneTheme} style={{ height: "100%" }}>
        <div className="app-root">
          <Workspace />
        </div>
      </FluentProvider>
    </QueryClientProvider>
  );
}
