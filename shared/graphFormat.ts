import type { FeatureEdge, FeatureNode, Graph } from './types.ts';

/** Key order for bubbles in data/graph.json: identity first, layout last. */
const NODE_KEYS = ['id', 'label', 'size', 'group', 'parent', 'tagline', 'icon', 'description', 'position'] as const;

const num = (n: number) => {
  const r = Math.round(n * 10) / 10;
  return Object.is(r, -0) ? '0' : String(r);
};

function formatNode(n: FeatureNode): string {
  const fields: string[] = [];
  for (const key of NODE_KEYS) {
    const value = n[key];
    if (value === undefined) continue;
    if (key === 'position') {
      const p = value as NonNullable<FeatureNode['position']>;
      fields.push(`"position": { "x": ${num(p.x)}, "y": ${num(p.y)} }`);
    } else {
      fields.push(`${JSON.stringify(key)}: ${JSON.stringify(value)}`);
    }
  }
  return `    {\n${fields.map((f) => `      ${f}`).join(',\n')}\n    }`;
}

function formatEdge(e: FeatureEdge): string {
  const parts: string[] = [];
  if (e.id !== `${e.source}->${e.target}`) parts.push(`"id": ${JSON.stringify(e.id)}`);
  parts.push(`"source": ${JSON.stringify(e.source)}`, `"target": ${JSON.stringify(e.target)}`, `"kind": ${JSON.stringify(e.kind)}`);
  if (e.label) parts.push(`"label": ${JSON.stringify(e.label)}`);
  return `    { ${parts.join(', ')} }`;
}

/**
 * Serialise the graph the way data/graph.json is stored: stable key order, one bubble
 * per block, one connection per line. Edge ids are left out when they are the default
 * "source->target". The same graph always produces the same text, so diffs stay small.
 */
export function formatGraph(graph: Graph): string {
  const list = (items: string[]) => (items.length ? `[\n${items.join(',\n')}\n  ]` : '[]');
  return `{\n  "version": 1,\n  "nodes": ${list(graph.nodes.map(formatNode))},\n  "edges": ${list(graph.edges.map(formatEdge))}\n}\n`;
}
