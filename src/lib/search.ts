import type { FeatureNode, Graph } from '../../shared/types';

export interface SearchHit {
  node: FeatureNode;
  parentLabel?: string;
  inLabel: boolean;
}

/** Ranked search over labels first, then taglines and descriptions. */
export function searchNodes(graph: Graph, query: string, hiddenGroups: string[] = [], limit = 8): SearchHit[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const byId = new Map(graph.nodes.map((n) => [n.id, n]));
  const scored: Array<{ hit: SearchHit; score: number }> = [];
  for (const n of graph.nodes) {
    if (hiddenGroups.includes(n.group) && n.size !== 'hub') continue;
    const label = n.label.toLowerCase();
    let score = -1;
    if (label === q) score = 100;
    else if (label.startsWith(q)) score = 80;
    else if (label.split(/[\s/+-]+/).some((w) => w.startsWith(q))) score = 65;
    else if (label.includes(q)) score = 50;
    else if (n.tagline?.toLowerCase().includes(q)) score = 30;
    else if (n.description.toLowerCase().includes(q)) score = 20;
    if (score < 0) continue;
    if (n.size === 'major') score += 3;
    scored.push({ hit: { node: n, parentLabel: n.parent ? byId.get(n.parent)?.label : undefined, inLabel: score >= 50 }, score });
  }
  return scored.sort((a, b) => b.score - a.score).slice(0, limit).map((s) => s.hit);
}
