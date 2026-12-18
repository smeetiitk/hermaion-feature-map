import { getViewportForBounds, type ReactFlowInstance } from '@xyflow/react';
import { toPng } from 'html-to-image';
import { downloadDataUrl, stamp } from './download';

/** Render the whole map (not just the visible area) to a PNG and download it. */
export async function exportPng(rf: ReactFlowInstance, theme: 'dark' | 'light') {
  const nodes = rf.getNodes().filter((n) => !n.hidden);
  const bounds = rf.getNodesBounds(nodes);
  // Leave room for minor labels hanging below the outer ring.
  const padded = { x: bounds.x - 60, y: bounds.y - 60, width: bounds.width + 120, height: bounds.height + 160 };
  const width = 2800;
  const height = Math.round((width * padded.height) / padded.width);
  const viewport = getViewportForBounds(padded, width, height, 0.05, 4, 0.02);
  const el = document.querySelector<HTMLElement>('.react-flow__viewport');
  if (!el) throw new Error('Canvas not found');
  const dataUrl = await toPng(el, {
    backgroundColor: theme === 'dark' ? '#08090b' : '#f5f5f7',
    width,
    height,
    pixelRatio: 1,
    style: {
      width: `${width}px`,
      height: `${height}px`,
      transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})`,
    },
  });
  downloadDataUrl(dataUrl, `hermaion-feature-map-${stamp()}.png`);
}
