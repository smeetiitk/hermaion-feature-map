import type { ReactFlowInstance } from '@xyflow/react';
import { radialLayout } from '../../shared/layout';
import type { Position } from '../../shared/types';
import { useMap } from '../store/mapStore';
import { fitAll } from './focus';

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/** Animate every bubble to its radial-layout position, as one undoable step. */
export function animateRelayout(rf: ReactFlowInstance, duration = 750) {
  const { graph } = useMap.getState();
  if (!graph) return;
  const target = radialLayout(graph);
  const start = new Map<string, Position>(graph.nodes.map((n) => [n.id, n.position ?? { x: 0, y: 0 }]));
  useMap.getState().beginTransient();
  const t0 = performance.now();
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const frame = (now: number) => {
    const t = reduce ? 1 : Math.min(1, (now - t0) / duration);
    const k = ease(t);
    useMap.getState().setLivePositions(
      graph.nodes
        .filter((n) => target[n.id])
        .map((n) => {
          const a = start.get(n.id)!;
          const b = target[n.id];
          return { id: n.id, position: { x: Math.round((a.x + (b.x - a.x) * k) * 10) / 10, y: Math.round((a.y + (b.y - a.y) * k) * 10) / 10 } };
        }),
    );
    if (t < 1) requestAnimationFrame(frame);
    else {
      useMap.getState().endTransient();
      fitAll(rf, 600);
    }
  };
  requestAnimationFrame(frame);
}
