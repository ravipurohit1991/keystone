import type { Assumption, Decision, Link } from "../api/types";

export const NODE_SIZE = {
  decision: { w: 232, h: 96 },
  assumption: { w: 216, h: 88 },
} as const;

const SLOT = 276;
const LAYER_GAP = 184;
const PAD = 56;

export type NodeKind = "assumption" | "decision";

export interface PlacedNode {
  key: string;
  kind: NodeKind;
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface GraphLayout {
  nodes: Map<string, PlacedNode>;
  width: number;
  height: number;
}

export const nodeKey = (kind: NodeKind, id: number) => `${kind}-${id}`;

/**
 * Structural layout: assumptions form the foundation row at the bottom,
 * decisions stack above it by dependency depth (a decision always sits at
 * least one layer above everything it rests on). Horizontal order is chosen
 * with barycenter passes so edges stay short.
 */
export function layoutGraph(
  assumptions: Assumption[],
  decisions: Decision[],
  links: Link[],
): GraphLayout {
  const decisionIds = new Set(decisions.map((d) => d.id));
  const assumptionIds = new Set(assumptions.map((a) => a.id));
  const usable = links.filter(
    (link) =>
      decisionIds.has(link.decision_id) &&
      (link.source_type === "assumption"
        ? assumptionIds.has(link.source_id)
        : decisionIds.has(link.source_id)),
  );

  const upstreamOf = new Map<number, number[]>();
  for (const link of usable) {
    if (link.source_type === "decision") {
      const list = upstreamOf.get(link.decision_id) ?? [];
      list.push(link.source_id);
      upstreamOf.set(link.decision_id, list);
    }
  }

  const depthMemo = new Map<number, number>();
  const depthOf = (id: number, trail: Set<number>): number => {
    const memo = depthMemo.get(id);
    if (memo !== undefined) return memo;
    if (trail.has(id)) return 1;
    trail.add(id);
    const parents = upstreamOf.get(id) ?? [];
    const depth = parents.length ? 1 + Math.max(...parents.map((p) => depthOf(p, trail))) : 1;
    depthMemo.set(id, depth);
    return depth;
  };
  for (const decision of decisions) depthOf(decision.id, new Set());

  const maxDepth = decisions.length
    ? Math.max(...decisions.map((d) => depthMemo.get(d.id) ?? 1))
    : 0;
  const layers: { kind: NodeKind; ids: number[] }[] = [
    { kind: "assumption", ids: assumptions.map((a) => a.id) },
  ];
  for (let depth = 1; depth <= maxDepth; depth += 1) {
    layers.push({
      kind: "decision",
      ids: decisions.filter((d) => depthMemo.get(d.id) === depth).map((d) => d.id),
    });
  }

  const maxCount = Math.max(1, ...layers.map((layer) => layer.ids.length));
  const width = PAD * 2 + maxCount * SLOT;
  const height = PAD * 2 + NODE_SIZE.assumption.h + maxDepth * LAYER_GAP;

  const nodes = new Map<string, PlacedNode>();
  const centerOf = (kind: NodeKind, id: number): number | undefined => {
    const node = nodes.get(nodeKey(kind, id));
    return node ? node.x + node.w / 2 : undefined;
  };

  const placeLayer = (kind: NodeKind, ids: number[], layerIndex: number) => {
    const size = NODE_SIZE[kind];
    const start = (width - ids.length * SLOT) / 2 + SLOT / 2;
    const y = height - PAD - size.h - layerIndex * LAYER_GAP;
    ids.forEach((id, index) => {
      nodes.set(nodeKey(kind, id), {
        key: nodeKey(kind, id),
        kind,
        id,
        x: start + index * SLOT - size.w / 2,
        y,
        w: size.w,
        h: size.h,
      });
    });
  };

  const sourceCenters = (decisionId: number): number[] =>
    usable
      .filter((link) => link.decision_id === decisionId)
      .map((link) =>
        centerOf(link.source_type === "assumption" ? "assumption" : "decision", link.source_id),
      )
      .filter((x): x is number => x !== undefined);

  const dependentCenters = (kind: NodeKind, id: number): number[] =>
    usable
      .filter(
        (link) =>
          link.source_id === id &&
          link.source_type === (kind === "assumption" ? "assumption" : "decision"),
      )
      .map((link) => centerOf("decision", link.decision_id))
      .filter((x): x is number => x !== undefined);

  const mean = (values: number[], fallback: number): number =>
    values.length ? values.reduce((a, b) => a + b, 0) / values.length : fallback;

  // Initial pass: place everything bottom-up in insertion order.
  layers.forEach((layer, index) => placeLayer(layer.kind, layer.ids, index));

  // Refine: order each decision layer by the barycenter of its foundations,
  // then pull the foundation row toward its dependents, then settle once more.
  for (let iteration = 0; iteration < 2; iteration += 1) {
    for (let index = 1; index < layers.length; index += 1) {
      const layer = layers[index];
      layer.ids = [...layer.ids].sort(
        (a, b) =>
          mean(sourceCenters(a), centerOf("decision", a) ?? 0) -
          mean(sourceCenters(b), centerOf("decision", b) ?? 0),
      );
      placeLayer(layer.kind, layer.ids, index);
    }
    layers[0].ids = [...layers[0].ids].sort(
      (a, b) =>
        mean(dependentCenters("assumption", a), centerOf("assumption", a) ?? 0) -
        mean(dependentCenters("assumption", b), centerOf("assumption", b) ?? 0),
    );
    placeLayer("assumption", layers[0].ids, 0);
  }

  return { nodes, width, height };
}
