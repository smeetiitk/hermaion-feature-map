import { findFreeSpot, findHub } from './layout.ts';
import type { EdgeKind, FeatureEdge, FeatureGroupId, FeatureNode, Graph } from './types.ts';

export class GraphOpError extends Error {}

export function slugify(label: string): string {
  const s = label
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return s || 'feature';
}

export function uniqueId(graph: Graph, base: string): string {
  const ids = new Set(graph.nodes.map((n) => n.id));
  if (!ids.has(base)) return base;
  let i = 2;
  while (ids.has(`${base}-${i}`)) i++;
  return `${base}-${i}`;
}

export const edgeId = (source: string, target: string) => `${source}->${target}`;

export function getNode(graph: Graph, id: string): FeatureNode | undefined {
  return graph.nodes.find((n) => n.id === id);
}

export function areConnected(graph: Graph, a: string, b: string): boolean {
  return graph.edges.some((e) => (e.source === a && e.target === b) || (e.source === b && e.target === a));
}

export function neighbourIds(graph: Graph, id: string): Set<string> {
  const out = new Set<string>();
  for (const e of graph.edges) {
    if (e.source === id) out.add(e.target);
    if (e.target === id) out.add(e.source);
  }
  return out;
}

export interface AddFeatureInput {
  label: string;
  size: 'major' | 'minor';
  group: FeatureGroupId;
  description: string;
  connectTo: string[];
  tagline?: string;
  icon?: string;
}

export interface AddFeatureResult {
  graph: Graph;
  node: FeatureNode;
  connected: FeatureNode[];
  ignoredIds: string[];
}

export function addFeature(graph: Graph, input: AddFeatureInput): AddFeatureResult {
  const label = input.label.trim();
  if (!label) throw new GraphOpError('label is required');
  const hub = findHub(graph);
  const targets: FeatureNode[] = [];
  const ignoredIds: string[] = [];
  for (const id of input.connectTo) {
    const n = getNode(graph, id);
    if (n && !targets.includes(n)) targets.push(n);
    else if (!n) ignoredIds.push(id);
  }

  const id = uniqueId(graph, slugify(label));
  const edges: FeatureEdge[] = [];
  let parent: string | undefined;

  if (input.size === 'major') {
    if (hub) edges.push({ id: edgeId(hub.id, id), source: hub.id, target: id, kind: 'tree' });
    for (const t of targets) if (t.id !== hub?.id) edges.push({ id: edgeId(id, t.id), source: id, target: t.id, kind: 'link' });
  } else {
    const parentNode = targets.find((t) => t.size === 'major') ?? (targets[0]?.parent ? getNode(graph, targets[0].parent) : undefined);
    if (parentNode) {
      parent = parentNode.id;
      edges.push({ id: edgeId(parentNode.id, id), source: parentNode.id, target: id, kind: 'tree' });
    } else if (hub && (targets.length === 0 || targets[0].id === hub.id)) {
      edges.push({ id: edgeId(hub.id, id), source: hub.id, target: id, kind: 'tree' });
    }
    for (const t of targets) {
      if (t.id === parent || t.id === hub?.id) continue;
      edges.push({ id: edgeId(id, t.id), source: id, target: t.id, kind: 'link' });
    }
  }

  const anchorId = parent ?? targets[0]?.id ?? hub?.id;
  const node: FeatureNode = {
    id,
    label,
    size: input.size,
    group: input.group,
    description: input.description.trim(),
    ...(input.tagline?.trim() ? { tagline: input.tagline.trim() } : {}),
    ...(input.icon ? { icon: input.icon } : {}),
    ...(parent ? { parent } : {}),
    position: findFreeSpot(graph, anchorId, input.size),
  };

  // Keep majors of the same group next to each other so a re-layout keeps families together.
  const nodes = [...graph.nodes];
  if (node.size === 'major') {
    let idx = -1;
    nodes.forEach((n, i) => {
      if (n.size === 'major' && n.group === node.group) idx = i;
    });
    if (idx >= 0) nodes.splice(idx + 1, 0, node);
    else nodes.push(node);
  } else {
    nodes.push(node);
  }

  return {
    graph: { ...graph, nodes, edges: [...graph.edges, ...edges] },
    node,
    connected: targets,
    ignoredIds,
  };
}

export function connectFeatures(graph: Graph, from: string, to: string, kind: EdgeKind = 'link'): { graph: Graph; edge: FeatureEdge } {
  const a = getNode(graph, from);
  const b = getNode(graph, to);
  if (!a) throw new GraphOpError(`No bubble with id "${from}"`);
  if (!b) throw new GraphOpError(`No bubble with id "${to}"`);
  if (from === to) throw new GraphOpError('Cannot connect a bubble to itself');
  if (areConnected(graph, from, to)) throw new GraphOpError(`"${a.label}" and "${b.label}" are already connected`);
  const edge: FeatureEdge = { id: edgeId(from, to), source: from, target: to, kind };
  return { graph: { ...graph, edges: [...graph.edges, edge] }, edge };
}

export function disconnect(graph: Graph, a: string, b: string): Graph {
  return {
    ...graph,
    edges: graph.edges.filter((e) => !((e.source === a && e.target === b) || (e.source === b && e.target === a))),
  };
}

export interface FeaturePatch {
  label?: string;
  description?: string;
  group?: FeatureNode['group'];
  tagline?: string;
  icon?: string;
  size?: FeatureNode['size'];
}

export function updateFeature(graph: Graph, id: string, patch: FeaturePatch): { graph: Graph; node: FeatureNode; changed: string[] } {
  const node = getNode(graph, id);
  if (!node) throw new GraphOpError(`No bubble with id "${id}"`);
  const changed: string[] = [];
  const next: FeatureNode = { ...node };
  if (patch.label !== undefined && patch.label.trim() && patch.label.trim() !== node.label) {
    next.label = patch.label.trim();
    changed.push('name');
  }
  if (patch.description !== undefined && patch.description.trim() !== node.description) {
    next.description = patch.description.trim();
    changed.push('description');
  }
  if (patch.group !== undefined && patch.group !== node.group && node.size !== 'hub') {
    next.group = patch.group;
    changed.push('group');
  }
  if (patch.tagline !== undefined && (patch.tagline.trim() || undefined) !== node.tagline) {
    if (patch.tagline.trim()) next.tagline = patch.tagline.trim();
    else delete next.tagline;
    changed.push('tagline');
  }
  if (patch.icon !== undefined && patch.icon !== node.icon) {
    next.icon = patch.icon || undefined;
    changed.push('icon');
  }
  if (patch.size !== undefined && patch.size !== node.size && node.size !== 'hub' && patch.size !== 'hub') {
    next.size = patch.size;
    if (patch.size === 'major') delete next.parent;
    changed.push('size');
  }
  return {
    graph: { ...graph, nodes: graph.nodes.map((n) => (n.id === id ? next : n)) },
    node: next,
    changed,
  };
}

/** Remove a bubble. Removing a major also removes the sub-features that hang off it. */
export function removeFeature(graph: Graph, id: string): { graph: Graph; removed: FeatureNode[] } {
  const node = getNode(graph, id);
  if (!node) throw new GraphOpError(`No bubble with id "${id}"`);
  if (node.size === 'hub') throw new GraphOpError('The central hub cannot be removed');
  const removeIds = new Set([id]);
  if (node.size === 'major') {
    for (const n of graph.nodes) if (n.size === 'minor' && n.parent === id) removeIds.add(n.id);
  }
  return {
    graph: {
      ...graph,
      nodes: graph.nodes.filter((n) => !removeIds.has(n.id)),
      edges: graph.edges.filter((e) => !removeIds.has(e.source) && !removeIds.has(e.target)),
    },
    removed: graph.nodes.filter((n) => removeIds.has(n.id)),
  };
}

/** Drop edges pointing at missing nodes and duplicate ids; used after import. */
export function sanitizeGraph(graph: Graph): Graph {
  const seen = new Set<string>();
  const nodes = graph.nodes.filter((n) => (seen.has(n.id) ? false : (seen.add(n.id), true)));
  const edgeSeen = new Set<string>();
  const edges = graph.edges.filter((e) => {
    if (!seen.has(e.source) || !seen.has(e.target) || e.source === e.target) return false;
    if (edgeSeen.has(e.id)) return false;
    edgeSeen.add(e.id);
    return true;
  });
  return { ...graph, nodes, edges };
}
