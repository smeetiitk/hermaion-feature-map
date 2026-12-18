import type { FeatureEdge, FeatureNode, Graph } from './types.ts';

export interface GraphDiff {
  addedNodes: FeatureNode[];
  removedNodes: FeatureNode[];
  /** Text, size, group, parent or icon changed. */
  changedNodes: FeatureNode[];
  /** Ids whose position changed (and nothing else). */
  movedIds: string[];
  addedEdges: FeatureEdge[];
  removedEdges: FeatureEdge[];
  changedEdges: FeatureEdge[];
}

const contentKey = (n: FeatureNode) => JSON.stringify([n.label, n.size, n.group, n.parent, n.tagline, n.icon, n.description]);
const edgeKey = (e: FeatureEdge) => JSON.stringify([e.source, e.target, e.kind, e.label]);

export function diffGraphs(prev: Graph, next: Graph): GraphDiff {
  const before = new Map(prev.nodes.map((n) => [n.id, n]));
  const after = new Map(next.nodes.map((n) => [n.id, n]));
  const d: GraphDiff = { addedNodes: [], removedNodes: [], changedNodes: [], movedIds: [], addedEdges: [], removedEdges: [], changedEdges: [] };
  for (const n of next.nodes) {
    const old = before.get(n.id);
    if (!old) d.addedNodes.push(n);
    else if (contentKey(old) !== contentKey(n)) d.changedNodes.push(n);
    else if (old.position?.x !== n.position?.x || old.position?.y !== n.position?.y) d.movedIds.push(n.id);
  }
  for (const n of prev.nodes) if (!after.has(n.id)) d.removedNodes.push(n);

  const eBefore = new Map(prev.edges.map((e) => [e.id, e]));
  const eAfter = new Map(next.edges.map((e) => [e.id, e]));
  for (const e of next.edges) {
    const old = eBefore.get(e.id);
    if (!old) d.addedEdges.push(e);
    else if (edgeKey(old) !== edgeKey(e)) d.changedEdges.push(e);
  }
  for (const e of prev.edges) if (!eAfter.has(e.id)) d.removedEdges.push(e);
  return d;
}

export const isEmptyDiff = (d: GraphDiff) => Object.values(d).every((list) => list.length === 0);

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** A headline ("Added “Pilot audit”") and a detail line ("+1 bubble · +2 connections"). */
export function describeDiff(d: GraphDiff): { title: string; detail: string } {
  const { addedNodes: a, removedNodes: r, changedNodes: c } = d;
  let title = 'Map updated';
  if (a.length === 1 && !r.length) title = `Added “${a[0].label}”`;
  else if (a.length > 1 && !r.length) title = `Added ${plural(a.length, 'bubble')}`;
  else if (r.length === 1 && !a.length) title = `Removed “${r[0].label}”`;
  else if (r.length > 1 && !a.length) title = `Removed ${plural(r.length, 'bubble')}`;
  else if (!a.length && !r.length && c.length === 1) title = `Updated “${c[0].label}”`;
  else if (!a.length && !r.length && c.length > 1) title = `Updated ${plural(c.length, 'bubble')}`;
  else if (!a.length && !r.length && !c.length && (d.addedEdges.length || d.removedEdges.length || d.changedEdges.length)) title = 'Connections updated';
  else if (!a.length && !r.length && !c.length && d.movedIds.length) title = `Moved ${plural(d.movedIds.length, 'bubble')}`;

  const parts: string[] = [];
  if (a.length) parts.push(`+${plural(a.length, 'bubble')}`);
  if (r.length) parts.push(`−${plural(r.length, 'bubble')}`);
  if (c.length) parts.push(`${c.length} edited`);
  if (d.addedEdges.length) parts.push(`+${plural(d.addedEdges.length, 'connection')}`);
  if (d.removedEdges.length) parts.push(`−${plural(d.removedEdges.length, 'connection')}`);
  if (d.changedEdges.length) parts.push(`${plural(d.changedEdges.length, 'connection')} changed`);
  if (d.movedIds.length) parts.push(`${d.movedIds.length} moved`);
  return { title, detail: parts.join(' · ') };
}
