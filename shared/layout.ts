import { edgeControlPoint } from './edgeCurve.ts';
import type { FeatureNode, Graph, NodeSize, Position } from './types.ts';

/** Rendered circle diameter per bubble size (px, canvas units). */
export const NODE_DIAMETER: Record<NodeSize, number> = { hub: 196, major: 140, minor: 70 };

/** Collision radius per size: minors reserve room for their label underneath. */
const FOOTPRINT: Record<NodeSize, number> = { hub: 118, major: 84, minor: 56 };

const SECTOR_GAP = 2; // empty "units" between neighbouring families on the ring
const MIN_MINOR_ARC = 66; // px of arc per minor on the inner minor row
const MIN_MAJOR_GAP = 200; // px between neighbouring majors
const RING_GAP = 240; // px between the major ring and the inner minor row
const STAGGER = 112; // every other minor sits on an outer row, so labels never collide

const round = (n: number) => Math.round(n * 10) / 10;

export function findHub(graph: Graph): FeatureNode | undefined {
  return graph.nodes.find((n) => n.size === 'hub');
}

/** Minors grouped by their parent major (falls back to an incoming tree edge from a major). */
function childrenByMajor(graph: Graph): Map<string, FeatureNode[]> {
  const byId = new Map(graph.nodes.map((n) => [n.id, n]));
  const map = new Map<string, FeatureNode[]>();
  for (const n of graph.nodes) if (n.size === 'major') map.set(n.id, []);
  for (const n of graph.nodes) {
    if (n.size !== 'minor') continue;
    let parentId = n.parent && map.has(n.parent) ? n.parent : undefined;
    if (!parentId) {
      const e = graph.edges.find((e) => e.target === n.id && byId.get(e.source)?.size === 'major');
      parentId = e?.source;
    }
    if (parentId) map.get(parentId)!.push(n);
  }
  return map;
}

/**
 * Radial layout: hub at the centre, majors on an inner ring, minors fanned out in two
 * staggered rows inside their parent's angular sector. Every family gets a slice of the
 * circle proportional to its number of children, so the outer rows never overlap.
 */
export function radialLayout(graph: Graph): Record<string, Position> {
  const out: Record<string, Position> = {};
  const hub = findHub(graph);
  const center = { x: 0, y: 0 };
  if (hub) out[hub.id] = center;

  const children = childrenByMajor(graph);
  const placed = new Set<string>();
  for (const kids of children.values()) kids.forEach((k) => placed.add(k.id));

  type Family = { major?: FeatureNode; kids: FeatureNode[]; weight: number };
  const families: Family[] = [];
  for (const n of graph.nodes) {
    if (n.size === 'major') {
      const kids = children.get(n.id) ?? [];
      families.push({ major: n, kids, weight: Math.max(kids.length, 2) + SECTOR_GAP });
    }
  }
  // Minors with no major to hang off get their own little sector.
  const loose = graph.nodes.filter((n) => n.size === 'minor' && !placed.has(n.id));
  if (loose.length) families.push({ kids: loose, weight: Math.max(loose.length, 1) + SECTOR_GAP });
  // Extra hubs (shouldn't happen, but never lose a node) are treated like majors.
  for (const n of graph.nodes) {
    if (n.size === 'hub' && n !== hub) families.push({ major: n, kids: [], weight: 2 + SECTOR_GAP });
  }
  if (!families.length) return out;

  const totalUnits = families.reduce((s, f) => s + f.weight, 0);
  const unit = (Math.PI * 2) / totalUnits;

  // Ring radii scale with how crowded the map is.
  let minMajorSep = Math.PI * 2;
  let acc = 0;
  const centers: number[] = [];
  for (const f of families) {
    centers.push(acc + f.weight / 2);
    acc += f.weight;
  }
  for (let i = 0; i < centers.length && centers.length > 1; i++) {
    const next = i === centers.length - 1 ? centers[0] + totalUnits : centers[i + 1];
    minMajorSep = Math.min(minMajorSep, (next - centers[i]) * unit);
  }
  const r1 = Math.max(460, families.length > 1 ? MIN_MAJOR_GAP / (2 * Math.sin(Math.min(minMajorSep, Math.PI) / 2)) : 0);
  const r2 = Math.max(r1 + RING_GAP, MIN_MINOR_ARC / unit);

  // Start so the first family sits at 12 o'clock.
  let cursor = -Math.PI / 2 - (families[0].weight / 2) * unit;
  for (const f of families) {
    const start = cursor;
    const span = f.weight * unit;
    const mid = start + span / 2;
    cursor += span;
    if (f.major) {
      out[f.major.id] = { x: round(center.x + Math.cos(mid) * r1), y: round(center.y + Math.sin(mid) * r1) };
    }
    const usable = span - SECTOR_GAP * unit;
    const n = f.kids.length;
    f.kids.forEach((kid, i) => {
      const a = n === 1 ? mid : start + (SECTOR_GAP / 2) * unit + ((i + 0.5) / n) * usable;
      const r = i % 2 === 1 ? r2 + STAGGER : r2;
      out[kid.id] = { x: round(center.x + Math.cos(a) * r), y: round(center.y + Math.sin(a) * r) };
    });
  }
  return out;
}

/** Where a bubble without a position should go: majors around the hub, minors next to their parent. */
function anchorFor(graph: Graph, node: FeatureNode): string | undefined {
  const positioned = (id: string | undefined) => (id && graph.nodes.some((n) => n.id === id && n.position) ? id : undefined);
  if (node.size === 'major') return findHub(graph)?.id;
  const treeParent = graph.edges.find((e) => e.kind === 'tree' && e.target === node.id)?.source;
  const neighbour = graph.edges.find((e) => (e.source === node.id && positioned(e.target)) || (e.target === node.id && positioned(e.source)));
  return (
    positioned(node.parent) ??
    positioned(treeParent) ??
    (neighbour ? (neighbour.source === node.id ? neighbour.target : neighbour.source) : undefined) ??
    findHub(graph)?.id
  );
}

/**
 * Give every bubble without a position one. Positions in `keep` (what the app already
 * shows) are used first; the rest go next to their parent, in a free spot clear of the
 * existing connections. When most of the map has no positions, those bubbles get the
 * radial layout instead. Returns the same object when nothing needed placing.
 */
export function placeMissing(graph: Graph, keep?: ReadonlyMap<string, Position>): Graph {
  let nodes = graph.nodes.map((n) => (n.position || !keep?.has(n.id) ? n : { ...n, position: keep.get(n.id) }));
  const missing = nodes.filter((n) => !n.position);
  if (!missing.length) return nodes.every((n, i) => n === graph.nodes[i]) ? graph : { ...graph, nodes };

  if (missing.length > nodes.length / 2) {
    const pos = radialLayout({ ...graph, nodes });
    return { ...graph, nodes: nodes.map((n) => (n.position ? n : { ...n, position: pos[n.id] ?? { x: 0, y: 0 } })) };
  }

  let g: Graph = { ...graph, nodes };
  for (const m of missing) {
    const position = m.size === 'hub' ? { x: 0, y: 0 } : findFreeSpot(g, anchorFor(g, m), m.size);
    nodes = g.nodes.map((n) => (n.id === m.id ? { ...n, position } : n));
    g = { ...g, nodes };
  }
  return g;
}

function isFree(graph: Graph, p: Position, size: NodeSize, ignoreId?: string): boolean {
  for (const n of graph.nodes) {
    if (!n.position || n.id === ignoreId) continue;
    const min = FOOTPRINT[size] + FOOTPRINT[n.size] + 10;
    const dx = n.position.x - p.x;
    const dy = n.position.y - p.y;
    if (dx * dx + dy * dy < min * min) return false;
  }
  return true;
}

/** Distance from p to the segment a–b. */
function segmentDistance(p: Position, a: Position, b: Position): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2)) : 0;
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

const CURVE_STEPS = 12;

/** How far p is from the nearest existing connection, measured along the curves the canvas draws. */
function edgeClearance(graph: Graph, p: Position): number {
  const pos = new Map(graph.nodes.filter((n) => n.position).map((n) => [n.id, n.position!]));
  const hub = findHub(graph)?.position ?? { x: 0, y: 0 };
  let min = Infinity;
  for (const e of graph.edges) {
    const a = pos.get(e.source);
    const b = pos.get(e.target);
    if (!a || !b) continue;
    const c = edgeControlPoint(a, b, e.kind, hub);
    let prev = a;
    for (let i = 1; i <= CURVE_STEPS; i++) {
      const t = i / CURVE_STEPS;
      const u = 1 - t;
      const q = { x: u * u * a.x + 2 * u * t * c.x + t * t * b.x, y: u * u * a.y + 2 * u * t * c.y + t * t * b.y };
      min = Math.min(min, segmentDistance(p, prev, q));
      prev = q;
    }
  }
  return min;
}

/**
 * Find a spot for a new bubble close to `anchorId` (or the hub) that doesn't overlap
 * anything and stays clear of existing connections. Anchored to the hub, it looks at
 * every gap between majors; anchored to a feature, it searches outward from it,
 * preferring the direction away from the hub.
 */
export function findFreeSpot(graph: Graph, anchorId: string | null | undefined, size: NodeSize): Position {
  const hub = findHub(graph);
  const hubPos = hub?.position ?? { x: 0, y: 0 };
  const anchor = (anchorId && graph.nodes.find((n) => n.id === anchorId && n.position)) || hub;
  const a = anchor?.position ?? hubPos;
  const at = (angle: number, dist: number, from: Position = a): Position => ({
    x: round(from.x + Math.cos(angle) * dist),
    y: round(from.y + Math.sin(angle) * dist),
  });
  // Spots closer than this to a drawn connection are only used when nothing else is free.
  const wantClear = FOOTPRINT[size];
  const pickBest = (cands: { p: Position; penalty: number }[], minClear: number) => {
    let best: Position | undefined;
    let bestScore = -Infinity;
    for (const c of cands) {
      if (!isFree(graph, c.p, size)) continue;
      const clear = edgeClearance(graph, c.p);
      if (clear < minClear) continue;
      const score = Math.min(clear, 140) - c.penalty;
      if (score > bestScore) {
        bestScore = score;
        best = c.p;
      }
    }
    return best;
  };

  if (!anchor || anchor.size === 'hub') {
    // Try the middle of every gap between majors, a few distances out from the hub.
    const majors = graph.nodes.filter((n) => n.size === 'major' && n.position);
    const angles = majors.map((m) => Math.atan2(m.position!.y - hubPos.y, m.position!.x - hubPos.x)).sort((x, y) => x - y);
    const meanR = majors.length
      ? majors.reduce((s, m) => s + Math.hypot(m.position!.x - hubPos.x, m.position!.y - hubPos.y), 0) / majors.length
      : 460;
    const baseDist = size === 'major' ? meanR : Math.max(meanR * 0.6, FOOTPRINT.hub + FOOTPRINT[size] + 90);
    const gaps: { angle: number; width: number }[] = [];
    if (angles.length >= 2) {
      for (let i = 0; i < angles.length; i++) {
        const next = i === angles.length - 1 ? angles[0] + Math.PI * 2 : angles[i + 1];
        gaps.push({ angle: angles[i] + (next - angles[i]) / 2, width: next - angles[i] });
      }
    } else {
      gaps.push({ angle: angles.length ? angles[0] + Math.PI : -Math.PI / 2, width: Math.PI * 2 });
    }
    const cands: { p: Position; penalty: number }[] = [];
    for (const g of gaps) {
      for (let ring = 0; ring < 6; ring++) {
        for (const nudge of [0, -0.25, 0.25]) {
          cands.push({
            p: at(g.angle + nudge * g.width, baseDist + ring * 70, hubPos),
            penalty: ring * 18 + Math.abs(nudge) * 40 - Math.min(g.width, Math.PI) * 25,
          });
        }
      }
    }
    const best = pickBest(cands, wantClear) ?? pickBest(cands, 0);
    if (best) return best;
  }

  // Search outward from the anchor in rings, preferring the direction away from the hub.
  const dx = a.x - hubPos.x;
  const dy = a.y - hubPos.y;
  const baseAngle = dx === 0 && dy === 0 ? -Math.PI / 2 : Math.atan2(dy, dx);
  const baseDist = FOOTPRINT[anchor?.size ?? 'hub'] + FOOTPRINT[size] + (size === 'minor' ? 60 : 110);
  const step = (16 * Math.PI) / 180;
  const ringCands = (ring: number) => {
    const dist = baseDist + ring * 64;
    const cands: { p: Position; penalty: number }[] = [];
    for (let k = 0; k <= 11; k++) {
      for (const sign of k === 0 ? [1] : [1, -1]) cands.push({ p: at(baseAngle + sign * k * step, dist), penalty: k * 7 });
    }
    return cands;
  };
  for (const minClear of [wantClear, 0]) {
    for (let ring = 0; ring < 10; ring++) {
      const best = pickBest(ringCands(ring), minClear);
      if (best) return best;
    }
  }
  return at(baseAngle, baseDist + 700);
}
