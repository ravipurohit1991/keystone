import { useEffect, useMemo, useRef, useState } from "react";

import type { Assumption, Decision, Graph } from "../api/types";
import { layoutGraph, nodeKey } from "../lib/layout";
import type { PlacedNode } from "../lib/layout";
import { percent, wrapText } from "../lib/utils";
import { palette, statusColor, stressColor } from "../theme";

export interface Selection {
  kind: "assumption" | "decision";
  id: number;
}

interface ViewTransform {
  x: number;
  y: number;
  k: number;
}

interface Props {
  graph: Graph;
  selection: Selection | null;
  onSelect: (selection: Selection | null) => void;
  showSuperseded: boolean;
  affectedIds: Set<number>;
  fitSignal: number;
}

const STATUS_LABEL: Record<string, string> = {
  holds: "HOLDS",
  shifted: "SHIFTED",
  broken: "BROKEN",
};

export function StructureCanvas({
  graph,
  selection,
  onSelect,
  showSuperseded,
  affectedIds,
  fitSignal,
}: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<ViewTransform>({ x: 0, y: 0, k: 1 });
  const [panning, setPanning] = useState(false);
  const dragRef = useRef<{ x: number; y: number } | null>(null);
  const movedRef = useRef(0);

  const decisions = useMemo(
    () => graph.decisions.filter((d) => showSuperseded || d.state === "active"),
    [graph.decisions, showSuperseded],
  );
  const layout = useMemo(
    () => layoutGraph(graph.assumptions, decisions, graph.links),
    [graph.assumptions, decisions, graph.links],
  );
  const stressOf = useMemo(
    () => new Map(graph.decisions.map((d) => [d.id, d.stress])),
    [graph.decisions],
  );

  const edges = useMemo(
    () =>
      graph.links
        .map((link) => {
          const target = layout.nodes.get(nodeKey("decision", link.decision_id));
          const source = layout.nodes.get(
            nodeKey(link.source_type === "assumption" ? "assumption" : "decision", link.source_id),
          );
          return target && source ? { link, source, target } : null;
        })
        .filter(
          (
            edge,
          ): edge is { link: Graph["links"][number]; source: PlacedNode; target: PlacedNode } =>
            edge !== null,
        ),
    [graph.links, layout],
  );

  const neighborKeys = useMemo(() => {
    if (!selection) return null;
    const keys = new Set([nodeKey(selection.kind, selection.id)]);
    for (const { link } of edges) {
      const sourceKey = nodeKey(
        link.source_type === "assumption" ? "assumption" : "decision",
        link.source_id,
      );
      const targetKey = nodeKey("decision", link.decision_id);
      if (keys.has(sourceKey)) keys.add(targetKey);
      if (keys.has(targetKey)) keys.add(sourceKey);
    }
    return keys;
  }, [selection, edges]);

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const cw = wrap.clientWidth;
    const ch = wrap.clientHeight;
    if (!cw || !ch) return;
    const k = Math.min(cw / layout.width, ch / layout.height, 1) * 0.96;
    setView({ k, x: (cw - layout.width * k) / 2, y: (ch - layout.height * k) / 2 });
  }, [fitSignal, layout.width, layout.height]);

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const rect = wrap.getBoundingClientRect();
      const px = event.clientX - rect.left;
      const py = event.clientY - rect.top;
      setView((v) => {
        const k = Math.min(2.5, Math.max(0.15, v.k * (event.deltaY < 0 ? 1.12 : 0.89)));
        return { k, x: px - ((px - v.x) * k) / v.k, y: py - ((py - v.y) * k) / v.k };
      });
    };
    wrap.addEventListener("wheel", onWheel, { passive: false });
    return () => wrap.removeEventListener("wheel", onWheel);
  }, []);

  const edgeAppearance = (edge: { link: Graph["links"][number] }) => {
    const { link } = edge;
    if (link.absorbed) return { color: palette.edgeAbsorbed, dash: "5 5", opacity: 0.45 };
    let load = 0;
    if (link.source_type === "assumption") {
      const status = graph.assumptions.find((a) => a.id === link.source_id)?.status;
      load = status === "broken" ? 1 : status === "shifted" ? 0.5 : 0;
    } else {
      load = stressOf.get(link.source_id) ?? 0;
    }
    return {
      color: load >= 0.25 ? stressColor(load) : palette.edgeCalm,
      dash: undefined,
      opacity: 0.85,
    };
  };

  return (
    <div className="canvas-wrap" ref={wrapRef}>
      <svg
        className={panning ? "panning" : undefined}
        onPointerDown={(event) => {
          if (event.button !== 0) return;
          dragRef.current = { x: event.clientX, y: event.clientY };
          movedRef.current = 0;
          setPanning(true);
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={(event) => {
          const drag = dragRef.current;
          if (!drag) return;
          const dx = event.clientX - drag.x;
          const dy = event.clientY - drag.y;
          movedRef.current += Math.abs(dx) + Math.abs(dy);
          dragRef.current = { x: event.clientX, y: event.clientY };
          setView((v) => ({ ...v, x: v.x + dx, y: v.y + dy }));
        }}
        onPointerUp={() => {
          dragRef.current = null;
          setPanning(false);
        }}
        onClick={() => {
          if (movedRef.current < 5) onSelect(null);
        }}
      >
        <defs>
          <pattern
            id="hatch-broken"
            width="9"
            height="9"
            patternTransform="rotate(45)"
            patternUnits="userSpaceOnUse"
          >
            <line x1="0" y1="0" x2="0" y2="9" stroke="rgba(241,112,123,0.22)" strokeWidth="4" />
          </pattern>
          <pattern
            id="hatch-shifted"
            width="12"
            height="12"
            patternTransform="rotate(45)"
            patternUnits="userSpaceOnUse"
          >
            <line x1="0" y1="0" x2="0" y2="12" stroke="rgba(240,180,67,0.13)" strokeWidth="4" />
          </pattern>
        </defs>
        <g transform={`translate(${view.x},${view.y}) scale(${view.k})`}>
          {edges.map(({ link, source, target }) => {
            const appearance = edgeAppearance({ link });
            const sx = source.x + source.w / 2;
            const sy = source.y;
            const tx = target.x + target.w / 2;
            const ty = target.y + target.h;
            const incident =
              !selection ||
              (selection.kind === "decision" && selection.id === link.decision_id) ||
              (selection.kind === link.source_type && selection.id === link.source_id);
            return (
              <path
                key={link.id}
                d={`M ${sx} ${sy} C ${sx} ${sy - 46}, ${tx} ${ty + 46}, ${tx} ${ty}`}
                fill="none"
                stroke={appearance.color}
                strokeWidth={1 + link.weight * 0.6}
                strokeDasharray={appearance.dash}
                opacity={incident ? appearance.opacity : 0.1}
              />
            );
          })}
          {[...layout.nodes.values()].map((node) => {
            const dimmed = neighborKeys !== null && !neighborKeys.has(node.key);
            if (node.kind === "assumption") {
              const assumption = graph.assumptions.find((a) => a.id === node.id);
              return assumption ? (
                <AssumptionNode
                  key={node.key}
                  assumption={assumption}
                  node={node}
                  selected={selection?.kind === "assumption" && selection.id === node.id}
                  dimmed={dimmed}
                  onSelect={onSelect}
                />
              ) : null;
            }
            const decision = decisions.find((d) => d.id === node.id);
            return decision ? (
              <DecisionNode
                key={node.key}
                decision={decision}
                node={node}
                selected={selection?.kind === "decision" && selection.id === node.id}
                dimmed={dimmed}
                affected={affectedIds.has(node.id)}
                onSelect={onSelect}
              />
            ) : null;
          })}
        </g>
      </svg>
    </div>
  );
}

function AssumptionNode({
  assumption,
  node,
  selected,
  dimmed,
  onSelect,
}: {
  assumption: Assumption;
  node: PlacedNode;
  selected: boolean;
  dimmed: boolean;
  onSelect: (selection: Selection) => void;
}) {
  const { w, h } = node;
  const shape = `M 18 0 H ${w - 18} L ${w} ${h} H 0 Z`;
  const lines = wrapText(assumption.title, 28, 2);
  return (
    <g
      transform={`translate(${node.x},${node.y})`}
      className="structure-node"
      opacity={dimmed ? 0.3 : 1}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => {
        event.stopPropagation();
        onSelect({ kind: "assumption", id: assumption.id });
      }}
    >
      <g className={selected ? "node-selected-glow" : undefined}>
        <path
          d={shape}
          fill={palette.foundationFill}
          stroke={selected ? palette.steel : palette.stroke}
          strokeWidth={selected ? 2 : 1.2}
        />
        {assumption.status !== "holds" && (
          <path d={shape} fill={`url(#hatch-${assumption.status})`} stroke="none" />
        )}
        <text
          x={24}
          y={19}
          fill={palette.textMuted}
          fontFamily="var(--ks-mono)"
          fontSize={9}
          letterSpacing={2}
        >
          ASSUMPTION
        </text>
        <text
          x={w - 22}
          y={19}
          textAnchor="end"
          fill={statusColor[assumption.status]}
          fontFamily="var(--ks-mono)"
          fontSize={9}
          letterSpacing={1.5}
          fontWeight={700}
        >
          {`● ${STATUS_LABEL[assumption.status]}`}
        </text>
        {lines.map((line, index) => (
          <text
            key={index}
            x={24}
            y={41 + index * 17}
            fill={palette.textPrimary}
            fontSize={12.5}
            fontWeight={600}
          >
            {line}
          </text>
        ))}
        <rect x={24} y={h - 15} width={w - 48} height={4} rx={2} fill="#0C1526" />
        <rect
          x={24}
          y={h - 15}
          width={(w - 48) * (assumption.confidence / 100)}
          height={4}
          rx={2}
          fill={palette.edgeCalm}
        />
        <title>{`${assumption.statement || assumption.title}\nConfidence: ${assumption.confidence}%`}</title>
      </g>
    </g>
  );
}

function DecisionNode({
  decision,
  node,
  selected,
  dimmed,
  affected,
  onSelect,
}: {
  decision: Decision;
  node: PlacedNode;
  selected: boolean;
  dimmed: boolean;
  affected: boolean;
  onSelect: (selection: Selection) => void;
}) {
  const { w, h } = node;
  const stress = decision.stress;
  const superseded = decision.state === "superseded";
  const wobble =
    superseded || stress < 0.25 ? "" : stress >= 0.55 ? "wobble-strong" : "wobble-mild";
  const lines = wrapText(decision.title, 30, 2);
  const barWidth = Math.max(stress > 0 ? 4 : 0, (w - 28) * stress);
  return (
    <g
      transform={`translate(${node.x},${node.y})`}
      className="structure-node"
      opacity={dimmed ? 0.3 : superseded ? 0.45 : 1}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => {
        event.stopPropagation();
        onSelect({ kind: "decision", id: decision.id });
      }}
    >
      <g className={`wobble-inner ${wobble} ${selected ? "node-selected-glow" : ""}`}>
        {affected && (
          <rect className="tremor-ring" x={-5} y={-5} width={w + 10} height={h + 10} rx={14} />
        )}
        <rect
          width={w}
          height={h}
          rx={10}
          fill={palette.slabFill}
          stroke={selected ? palette.steel : stress >= 0.25 ? stressColor(stress) : palette.stroke}
          strokeWidth={selected ? 2 : stress >= 0.25 ? 1.6 : 1.2}
          strokeDasharray={superseded ? "6 4" : undefined}
        />
        <text
          x={14}
          y={19}
          fill={palette.textMuted}
          fontFamily="var(--ks-mono)"
          fontSize={9}
          letterSpacing={2}
        >
          {superseded ? "SUPERSEDED" : "DECISION"}
        </text>
        {stress > 0 && !superseded && (
          <text
            x={w - 14}
            y={19}
            textAnchor="end"
            fill={stressColor(stress)}
            fontFamily="var(--ks-mono)"
            fontSize={10}
            fontWeight={700}
          >
            {percent(stress)}
          </text>
        )}
        {lines.map((line, index) => (
          <text
            key={index}
            x={14}
            y={41 + index * 17}
            fill={palette.textPrimary}
            fontSize={13}
            fontWeight={600}
          >
            {line}
          </text>
        ))}
        <rect x={14} y={h - 18} width={w - 28} height={6} rx={3} fill="#0C1526" />
        {barWidth > 0 && (
          <rect x={14} y={h - 18} width={barWidth} height={6} rx={3} fill={stressColor(stress)} />
        )}
        <title>{`${decision.description || decision.title}\nStress: ${percent(stress)}`}</title>
      </g>
    </g>
  );
}
