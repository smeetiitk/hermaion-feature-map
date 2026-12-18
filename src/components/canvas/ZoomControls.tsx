import { Panel, useReactFlow, useViewport } from '@xyflow/react';
import { Maximize, Minus, Plus } from 'lucide-react';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { fitAll } from '../../lib/focus';
import { IconButton } from '../ui/primitives';

export function ZoomControls() {
  const rf = useReactFlow();
  const { zoomIn, zoomOut, zoomTo } = rf;
  const { zoom } = useViewport();
  const isMobile = useMediaQuery('(max-width: 767px)');

  return (
    <Panel position="bottom-left" style={{ margin: 16, marginLeft: isMobile ? 12 : 214, marginBottom: isMobile ? 12 : 16 }}>
      <div className="glass flex items-center gap-0.5 rounded-xl p-1">
        <IconButton label="Zoom out" tipSide="top" onClick={() => zoomOut({ duration: 200 })}>
          <Minus className="size-4" />
        </IconButton>
        <button
          type="button"
          onClick={() => zoomTo(1, { duration: 300 })}
          className="focus-ring h-8 w-12 rounded-lg text-[12px] font-medium tabular-nums text-muted transition-colors hover:bg-hover hover:text-fg"
          aria-label="Reset zoom to 100%"
          title="Reset to 100%"
        >
          {Math.round(zoom * 100)}%
        </button>
        <IconButton label="Zoom in" tipSide="top" onClick={() => zoomIn({ duration: 200 })}>
          <Plus className="size-4" />
        </IconButton>
        <div className="mx-0.5 h-5 w-px bg-line" />
        <IconButton label="Fit view" shortcut="F" tipSide="top" onClick={() => fitAll(rf, 500)}>
          <Maximize className="size-[15px]" />
        </IconButton>
      </div>
    </Panel>
  );
}
