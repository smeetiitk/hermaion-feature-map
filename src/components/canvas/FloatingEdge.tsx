import { EdgeLabelRenderer, useInternalNode, type Edge, type EdgeProps, type InternalNode } from '@xyflow/react';
import { memo } from 'react';
import type { EdgeKind } from '../../../shared/types';

export interface FlowEdgeData extends Record<string, unknown> {
  kind: EdgeKind;
  color: string;
  active: boolean;
  /** Canvas centre of the hub, used to decide which way cross-links bow. */
  hub: { x: number; y: number };
  label?: string;
  dimmed?: boolean;
}

export type FlowEdge = Edge<FlowEdgeData, 'floating'>;

function centerOf(n: InternalNode) {
  const w = n.measured.width ?? 0;
  const h = n.measured.height ?? 0;
  return { x: n.internals.positionAbsolute.x + w / 2, y: n.internals.positionAbsolute.y + h / 2, r: Math.min(w, h) / 2 };
}

const BEND: Record<EdgeKind, number> = { tree: 0.06, link: 0.2, upsell: 0.16 };

/** Quadratic curve between two circles, trimmed so it starts and ends on their rims. */
export function edgeGeometry(
  s: { x: number; y: number; r: number },
  t: { x: number; y: number; r: number },
  kind: EdgeKind,
  hub: { x: number; y: number },
) {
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
    // Bow toward the hub so cross-links arc through the open inner ring, unless that
    // would run the curve into the hub itself.
    sign = (hub.x - mx) * px + (hub.y - my) * py >= 0 ? 1 : -1;
    const apexX = mx + px * sign * off * 0.5;
    const apexY = my + py * sign * off * 0.5;
    if (Math.hypot(apexX - hub.x, apexY - hub.y) < 175) sign = -sign;
  }
  const cx = mx + px * sign * off;
  const cy = my + py * sign * off;

  const along = (from: { x: number; y: number }, by: number) => {
    const vx = cx - from.x;
    const vy = cy - from.y;
    const l = Math.hypot(vx, vy) || 1;
    return { x: from.x + (vx / l) * by, y: from.y + (vy / l) * by };
  };
  const a = along(s, s.r + 3);
  const b = along(t, t.r + 5);
  return {
    path: `M ${a.x},${a.y} Q ${cx},${cy} ${b.x},${b.y}`,
    labelX: 0.25 * a.x + 0.5 * cx + 0.25 * b.x,
    labelY: 0.25 * a.y + 0.5 * cy + 0.25 * b.y,
  };
}

export const FloatingEdge = memo(function FloatingEdge({ id, source, target, markerEnd, data }: EdgeProps<FlowEdge>) {
  const sourceNode = useInternalNode(source);
  const targetNode = useInternalNode(target);
  if (!sourceNode || !targetNode || !data) return null;

  const { path, labelX, labelY } = edgeGeometry(centerOf(sourceNode), centerOf(targetNode), data.kind, data.hub);
  const { kind, color, active } = data;
  const width = kind === 'upsell' ? 2 : active ? 1.75 : 1.25;

  return (
    <>
      {kind === 'upsell' && (
        <path d={path} fill="none" stroke={color} strokeWidth={7} strokeOpacity={0.14} strokeLinecap="round" style={{ filter: 'blur(3px)' }} />
      )}
      <path
        id={id}
        className="react-flow__edge-path"
        d={path}
        fill="none"
        stroke={color}
        strokeOpacity={active ? 0.35 : 1}
        strokeWidth={width}
        strokeDasharray={kind === 'link' && !active ? '5 6' : undefined}
        strokeLinecap="round"
        markerEnd={markerEnd}
      />
      {active && <path d={path} fill="none" className="edge-flow" stroke={color} strokeWidth={width + 0.5} strokeLinecap="round" />}
      {!active && kind === 'upsell' && (
        <path d={path} fill="none" className="edge-flow slow" stroke="rgba(255,255,255,0.6)" strokeWidth={width} strokeLinecap="round" />
      )}
      {/* wider invisible path makes the edge easier to hover */}
      <path d={path} fill="none" stroke="transparent" strokeWidth={14} className="react-flow__edge-interaction" />
      {data.label && (
        <EdgeLabelRenderer>
          <div
            className="nodrag nopan pointer-events-none absolute rounded-full border px-2 py-[2px] text-[10px] font-semibold uppercase tracking-[0.12em]"
            style={{
              transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
              color,
              borderColor: `${color}55`,
              background: 'var(--panel-solid)',
              boxShadow: `0 0 0 3px var(--canvas), 0 0 18px ${color}40`,
              opacity: data.dimmed ? 0.1 : 1,
              transition: 'opacity 260ms ease',
            }}
          >
            {data.label}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
});

export const edgeTypes = { floating: FloatingEdge };
