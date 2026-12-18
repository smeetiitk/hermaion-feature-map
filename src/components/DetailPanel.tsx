import { useReactFlow } from '@xyflow/react';
import { AnimatePresence, motion, useDragControls, type PanInfo } from 'framer-motion';
import { ArrowDownRight, ArrowUpRight, CornerLeftUp, Pencil, Sparkles, Trash2, Unlink, X } from 'lucide-react';
import { useMemo } from 'react';
import { GROUPS } from '../../shared/groups';
import { disconnect } from '../../shared/graphOps';
import type { FeatureNode } from '../../shared/types';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { deleteNode } from '../lib/actions';
import { focusNode, PANEL_WIDTH } from '../lib/focus';
import { iconFor } from '../lib/icons';
import { toast } from '../lib/toast';
import { useChat } from '../store/chatStore';
import { useMap } from '../store/mapStore';
import { useUi } from '../store/uiStore';
import { Button, cn, GroupDot, IconButton } from './ui/primitives';

interface Connection {
  node: FeatureNode;
  relation: 'parent' | 'child' | 'feeds' | 'fed-by' | 'upsell-to' | 'upsell-from';
  removable: boolean;
}

const SECTIONS: Array<{ key: Connection['relation'][]; title: string }> = [
  { key: ['parent'], title: 'Part of' },
  { key: ['upsell-from', 'upsell-to'], title: 'Upsell path' },
  { key: ['child'], title: 'Sub-features' },
  { key: ['fed-by'], title: 'Supported by' },
  { key: ['feeds'], title: 'Supports' },
];

const sizeLabel = { hub: 'Hub', major: 'Major feature', minor: 'Sub-feature' } as const;

function ConnectionRow({ c, onOpen, onUnlink }: { c: Connection; onOpen: () => void; onUnlink?: () => void }) {
  const Icon = iconFor(c.node);
  const color = c.node.size === 'hub' ? '#8b7cf6' : GROUPS[c.node.group].color;
  const Arrow = c.relation === 'parent' ? CornerLeftUp : c.relation.endsWith('from') || c.relation === 'fed-by' ? ArrowDownRight : ArrowUpRight;
  return (
    <div className="group/row flex items-center gap-1 rounded-lg transition-colors hover:bg-hover">
      <button type="button" onClick={onOpen} className="focus-ring flex min-w-0 flex-1 items-center gap-2.5 rounded-lg px-2 py-1.5 text-left">
        <span className="flex size-6 shrink-0 items-center justify-center rounded-full" style={{ background: `${color}24`, color }}>
          <Icon className="size-3.5" />
        </span>
        <span className="min-w-0 flex-1 truncate text-[13px] text-fg">{c.node.label}</span>
        <Arrow className="size-3.5 shrink-0 text-subtle opacity-0 transition-opacity group-hover/row:opacity-100" />
      </button>
      {onUnlink && (
        <button
          type="button"
          onClick={onUnlink}
          aria-label={`Disconnect ${c.node.label}`}
          title="Disconnect"
          className="mr-1 flex size-6 shrink-0 items-center justify-center rounded-md text-subtle opacity-0 transition hover:bg-hover hover:text-fg focus:opacity-100 group-hover/row:opacity-100"
        >
          <Unlink className="size-3.5" />
        </button>
      )}
    </div>
  );
}

export function DetailPanel() {
  const rf = useReactFlow();
  const graph = useMap((s) => s.graph);
  const selectedId = useMap((s) => s.selectedId);
  const chatOpen = useUi((s) => s.chatOpen);
  const isMobile = useMediaQuery('(max-width: 767px)');
  const dragControls = useDragControls();
  const node = selectedId ? graph?.nodes.find((n) => n.id === selectedId) : undefined;

  const connections = useMemo(() => {
    if (!graph || !node) return [];
    const byId = new Map(graph.nodes.map((n) => [n.id, n]));
    const out: Connection[] = [];
    for (const e of graph.edges) {
      const outgoing = e.source === node.id;
      if (!outgoing && e.target !== node.id) continue;
      const other = byId.get(outgoing ? e.target : e.source);
      if (!other) continue;
      let relation: Connection['relation'];
      if (e.kind === 'tree') relation = outgoing ? 'child' : 'parent';
      else if (e.kind === 'upsell') relation = outgoing ? 'upsell-to' : 'upsell-from';
      else relation = outgoing ? 'feeds' : 'fed-by';
      out.push({ node: other, relation, removable: e.kind !== 'tree' });
    }
    return out;
  }, [graph, node]);

  const close = () => useMap.getState().select(null);
  const askClaude = () => {
    if (!node) return;
    const chat = useChat.getState();
    chat.dismissFocus(null);
    if (!chat.streaming) chat.setDraft(`Tell me about “${node.label}”: what it involves, why it matters, and how it connects to the rest of the map.`);
    useUi.getState().setChatOpen(true);
    chat.focusInput();
  };
  const unlink = (other: FeatureNode) => {
    const s = useMap.getState();
    if (!s.graph || !node) return;
    s.commit(disconnect(s.graph, node.id, other.id));
    toast(`Disconnected ${node.label} and ${other.label}`, { action: { label: 'Undo', onClick: () => useMap.getState().undo() } });
  };

  const onDragEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.y > 90 || info.velocity.y > 600) close();
  };

  const visible = !!node && !(isMobile && chatOpen);
  const color = node ? (node.size === 'hub' ? '#8b7cf6' : GROUPS[node.group].color) : '#8b7cf6';
  const Icon = node ? iconFor(node) : Sparkles;

  return (
    <AnimatePresence>
      {visible && node && (
        <motion.aside
          key="panel"
          initial={isMobile ? { y: '100%' } : { x: PANEL_WIDTH + 24, opacity: 0.6 }}
          animate={isMobile ? { y: 0 } : { x: 0, opacity: 1 }}
          exit={isMobile ? { y: '100%' } : { x: PANEL_WIDTH + 24, opacity: 0.6 }}
          transition={{ type: 'spring', stiffness: 380, damping: 36 }}
          drag={isMobile ? 'y' : false}
          dragControls={dragControls}
          dragListener={false}
          dragConstraints={{ top: 0, bottom: 0 }}
          dragElastic={{ top: 0, bottom: 0.6 }}
          onDragEnd={onDragEnd}
          className={cn(
            'glass pointer-events-auto absolute z-30 flex flex-col overflow-hidden',
            isMobile ? 'inset-x-0 bottom-0 max-h-[62dvh] rounded-t-[22px] pb-[env(safe-area-inset-bottom)]' : 'bottom-3 right-3 top-[68px] rounded-[18px]',
          )}
          style={isMobile ? { background: 'var(--elevated)' } : { width: PANEL_WIDTH }}
          aria-label={`Details for ${node.label}`}
        >
          {isMobile && (
            <div className="flex shrink-0 touch-none justify-center pt-2" onPointerDown={(e) => dragControls.start(e)}>
              <div className="h-1 w-10 rounded-full bg-line-strong" />
            </div>
          )}
          <div className={cn('relative shrink-0 px-5 pb-4 pt-4', isMobile && 'touch-none')} onPointerDown={(e) => isMobile && dragControls.start(e)}>
            <div
              className="pointer-events-none absolute inset-x-0 top-0 h-28 opacity-70"
              style={{ background: `radial-gradient(80% 100% at 20% 0%, ${color}2e, transparent 70%)` }}
            />
            <div className="relative flex items-start justify-between gap-3">
              <div className="flex items-center gap-2 pt-1 text-[11.5px] font-medium text-muted">
                <GroupDot color={color} />
                <span>{node.size === 'hub' ? 'Hub' : GROUPS[node.group].label}</span>
                <span className="text-subtle">·</span>
                <span>{sizeLabel[node.size]}</span>
              </div>
              <IconButton label="Close" shortcut="Esc" onClick={close} className="-mr-2 -mt-1" tipSide="left">
                <X className="size-4" />
              </IconButton>
            </div>
            <div className="relative mt-3 flex items-start gap-3">
              <span
                className="flex size-11 shrink-0 items-center justify-center rounded-full border"
                style={{ background: `${color}1f`, borderColor: `${color}55`, color }}
              >
                <Icon className="size-5" strokeWidth={1.8} />
              </span>
              <div className="min-w-0">
                <h2 className="text-[19px] font-semibold leading-snug tracking-[-0.02em] text-fg">{node.label}</h2>
                {node.tagline && (
                  <div className="mt-1.5 inline-flex rounded-full border border-line-strong bg-hover px-2 py-0.5 text-[11.5px] font-medium text-muted">
                    {node.tagline}
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto px-5 pb-4">
            <p className="text-[13.5px] leading-relaxed text-muted">{node.description || <span className="italic text-subtle">No description yet.</span>}</p>

            <div className="mt-5">
              <div className="mb-1.5 flex items-center justify-between">
                <h3 className="text-[11px] font-semibold uppercase tracking-[0.09em] text-subtle">Connected features</h3>
                <span className="text-[11px] tabular-nums text-subtle">{connections.length}</span>
              </div>
              {connections.length === 0 && <p className="py-2 text-[12.5px] text-subtle">Not connected to anything yet. Use Connect in the toolbar.</p>}
              {SECTIONS.map((sec) => {
                const items = connections.filter((c) => sec.key.includes(c.relation));
                if (!items.length) return null;
                return (
                  <div key={sec.title} className="mt-2">
                    <div className="px-2 pb-0.5 text-[11.5px] text-subtle">{sec.title}</div>
                    {items.map((c) => (
                      <ConnectionRow
                        key={`${c.relation}-${c.node.id}`}
                        c={c}
                        onOpen={() => focusNode(rf, c.node.id)}
                        onUnlink={c.removable ? () => unlink(c.node) : undefined}
                      />
                    ))}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="shrink-0 border-t border-line p-3">
            <Button variant="primary" className="w-full" onClick={askClaude}>
              <Sparkles className="size-4" /> Ask Claude about this
            </Button>
            <div className="mt-2 flex gap-2">
              <Button className="flex-1" onClick={() => useMap.getState().openDialog({ mode: 'edit', id: node.id })}>
                <Pencil className="size-3.5" /> Edit
              </Button>
              <Button
                variant="danger"
                className="flex-1"
                disabled={node.size === 'hub'}
                title={node.size === 'hub' ? 'The hub cannot be deleted' : undefined}
                onClick={() => deleteNode(node.id)}
              >
                <Trash2 className="size-3.5" /> Delete
              </Button>
            </div>
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
