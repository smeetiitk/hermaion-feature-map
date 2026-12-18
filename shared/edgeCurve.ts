import type { EdgeKind, Position } from './types.ts';

const BEND: Record<EdgeKind, number> = { tree: 0.06, link: 0.2, upsell: 0.16 };

/**
 * Control point of the quadratic curve drawn between two bubble centres. Tree edges are
 * almost straight; cross-links and upsells bow toward the hub so they arc through the
 * open inner ring, unless that would run the curve into the hub itself. Shared by the
 * canvas (to draw edges) and the layout (to keep new bubbles off them).
 */
export function edgeControlPoint(s: Position, t: Position, kind: EdgeKind, hub: Position): Position {
  const dx = t.x - s.x;
  const dy = t.y - s.y;
  const dist = Math.hypot(dx, dy) || 1;
  const mx = (s.x + t.x) / 2;
  const my = (s.y + t.y) / 2;
  const px = -dy / dist;
  const py = dx / dist;
  const off = dist * BEND[kind];

  let sign = 1;
  if (kind !== 'tree') {
    sign = (hub.x - mx) * px + (hub.y - my) * py >= 0 ? 1 : -1;
    const apexX = mx + px * sign * off * 0.5;
    const apexY = my + py * sign * off * 0.5;
    if (Math.hypot(apexX - hub.x, apexY - hub.y) < 175) sign = -sign;
  }
  return { x: mx + px * sign * off, y: my + py * sign * off };
}
