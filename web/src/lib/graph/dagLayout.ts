import type { ConceptGraph, ConceptNode } from "@contracts/moduleSpec";

export interface PositionedConceptNode {
  node: ConceptNode;
  layer: number;
  x: number;
  y: number;
}

/**
 * Computes a deterministic layered DAG layout (Kahn topological levels)
 * so prerequisite concepts flow top-to-bottom cleanly inside React Flow 13.
 */
export function computeLayeredDagLayout(
  graph: ConceptGraph,
  options: { xSpacing?: number; ySpacing?: number; nodeWidth?: number } = {},
): PositionedConceptNode[] {
  const xSpacing = options.xSpacing ?? 255;
  const ySpacing = options.ySpacing ?? 138;

  const nodeMap = new Map<string, ConceptNode>();
  const inDegree = new Map<string, number>();
  const children = new Map<string, string[]>();

  for (const node of graph.nodes) {
    nodeMap.set(node.id, node);
    inDegree.set(node.id, 0);
    children.set(node.id, []);
  }

  for (const edge of graph.edges) {
    if (!nodeMap.has(edge.source) || !nodeMap.has(edge.target)) continue;
    inDegree.set(edge.target, (inDegree.get(edge.target) ?? 0) + 1);
    children.get(edge.source)?.push(edge.target);
  }

  const layerById = new Map<string, number>();
  const queue: string[] = [];

  for (const node of graph.nodes) {
    if ((inDegree.get(node.id) ?? 0) === 0) {
      queue.push(node.id);
      layerById.set(node.id, 0);
    }
  }

  let head = 0;
  while (head < queue.length) {
    const current = queue[head++];
    const currentLayer = layerById.get(current) ?? 0;
    for (const nextId of children.get(current) ?? []) {
      const nextLayer = Math.max(layerById.get(nextId) ?? 0, currentLayer + 1);
      layerById.set(nextId, nextLayer);
      const remaining = (inDegree.get(nextId) ?? 1) - 1;
      inDegree.set(nextId, remaining);
      if (remaining === 0) {
        queue.push(nextId);
      }
    }
  }

  // Fallback for any disconnected or cyclic node
  for (const node of graph.nodes) {
    if (!layerById.has(node.id)) {
      layerById.set(node.id, 0);
    }
  }

  const layers = new Map<number, ConceptNode[]>();
  for (const node of graph.nodes) {
    const layer = layerById.get(node.id) ?? 0;
    const group = layers.get(layer) ?? [];
    group.push(node);
    layers.set(layer, group);
  }

  const positioned: PositionedConceptNode[] = [];
  const sortedLayers = [...layers.keys()].sort((a, b) => a - b);

  for (const layer of sortedLayers) {
    const group = layers.get(layer) ?? [];
    const totalWidth = (group.length - 1) * xSpacing;
    group.forEach((node, idx) => {
      positioned.push({
        node,
        layer,
        x: idx * xSpacing - totalWidth / 2,
        y: layer * ySpacing,
      });
    });
  }

  return positioned;
}

/**
 * Selects the highest-priority prerequisite concept node for Socrates to probe next.
 * Order: red prerequisite -> amber prerequisite -> untested root/unlocked prerequisite.
 */
export function selectNextPriorityNode(graph: ConceptGraph): ConceptNode | null {
  const layout = computeLayeredDagLayout(graph);
  const byLayer = [...layout].sort((a, b) => a.layer - b.layer);

  const firstRed = byLayer.find((item) => item.node.status === "red");
  if (firstRed) return firstRed.node;

  const firstAmber = byLayer.find((item) => item.node.status === "amber");
  if (firstAmber) return firstAmber.node;

  const greenSet = new Set(
    graph.nodes.filter((n) => n.status === "green").map((n) => n.id),
  );
  const parentsMap = new Map<string, string[]>();
  for (const node of graph.nodes) parentsMap.set(node.id, []);
  for (const edge of graph.edges) {
    parentsMap.get(edge.target)?.push(edge.source);
  }

  const readyUntested = byLayer.find((item) => {
    if (item.node.status !== "untested") return false;
    const parents = parentsMap.get(item.node.id) ?? [];
    return parents.every((pid) => greenSet.has(pid));
  });
  if (readyUntested) return readyUntested.node;

  const anyUntested = byLayer.find((item) => item.node.status === "untested");
  return anyUntested ? anyUntested.node : null;
}
