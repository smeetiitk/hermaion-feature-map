import type { ReactFlowInstance } from '@xyflow/react';
import { useMap } from '../store/mapStore';
import { useUi } from '../store/uiStore';

export const PANEL_WIDTH = 372;
export const CLAUDE_PANEL_WIDTH = 360;

/** Width on the right of a desktop screen covered by the detail panel and the Claude Code panel. */
function rightCover(withDetail: boolean) {
  return (withDetail ? PANEL_WIDTH + 12 : 0) + (useUi.getState().claudeOpen ? CLAUDE_PANEL_WIDTH + 12 : 0);
}

/** Select a bubble and glide the camera to it (leaving room for the detail panel). */
export function focusNode(rf: ReactFlowInstance, id: string, opts: { select?: boolean; pulse?: boolean; minZoom?: number } = {}) {
  const state = useMap.getState();
  const node = state.graph?.nodes.find((n) => n.id === id);
  if (!node?.position) return;
  if (opts.select ?? true) state.select(id);
  if (opts.pulse) state.pulse([id]);
  const zoom = Math.max(rf.getZoom(), opts.minZoom ?? 0.85);
  const desktop = window.matchMedia('(min-width: 768px)').matches;
  const offsetX = desktop ? rightCover(opts.select ?? true) / 2 / zoom : 0;
  const offsetY = !desktop && (opts.select ?? true) ? (window.innerHeight * 0.22) / zoom : 0;
  rf.setCenter(node.position.x + offsetX, node.position.y + offsetY, { zoom, duration: 650 });
}

/** Never zoom in past 100% when fitting (a near-empty map would otherwise fill the screen). */
export const FIT_MAX_ZOOM = 1;

/** Fit padding that keeps bubbles clear of the floating toolbar and corner controls. */
export function fitPadding() {
  const desktop = typeof window !== 'undefined' && window.matchMedia('(min-width: 768px)').matches;
  return desktop
    ? ({ top: '84px', bottom: '36px', left: '48px', right: '48px' } as const)
    : ({ top: '72px', bottom: '96px', left: '12px', right: '12px' } as const);
}

/** Fit the whole map in view. */
export function fitAll(rf: ReactFlowInstance, duration = 550) {
  return rf.fitView({ padding: fitPadding(), maxZoom: FIT_MAX_ZOOM, duration });
}

/**
 * After a tap/click selects a bubble, make sure the detail panel (desktop) or drawer
 * (mobile) isn't covering it. Only moves the camera when the bubble is hidden.
 */
export function revealNode(rf: ReactFlowInstance, id: string) {
  const node = useMap.getState().graph?.nodes.find((n) => n.id === id);
  if (!node?.position) return;
  const desktop = window.matchMedia('(min-width: 768px)').matches;
  const p = rf.flowToScreenPosition(node.position);
  const cover = rightCover(true);
  const covered = desktop ? p.x > window.innerWidth - cover - 90 : p.y > window.innerHeight * 0.4;
  if (!covered) return;
  const zoom = desktop ? rf.getZoom() : Math.max(rf.getZoom(), 0.55);
  const offsetX = desktop ? cover / 2 / zoom : 0;
  const offsetY = desktop ? 0 : (window.innerHeight * 0.22) / zoom;
  rf.setCenter(node.position.x + offsetX, node.position.y + offsetY, { zoom, duration: 550 });
}
