import {
  Background,
  BackgroundVariant,
  MarkerType,
  MiniMap,
  ReactFlow,
  useReactFlow,
  type NodeChangeset,
  type NodeMouseHandler,
} from '@xyflow/react';
import { useCallback, useMemo, useRef } from 'react';
import { GROUPS, withAlpha } from '../../../shared/groups';
import { connectFeatures, getNode, GraphOpError, neighbourIds } from '../../../shared/graphOps';
import { NODE_DIAMETER } from '../../../shared/layout';
import type { FeatureNode } from '../../../shared/types';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { FIT_MAX_ZOOM, fitPadding, revealNode } from '../../lib/focus';
import { searchNodes } from '../../lib/search';
import { toast } from '../../lib/toast';
import { cn } from '../ui/primitives';
import { useMap } from '../../store/mapStore';
import { useUi } from '../../store/uiStore';
import { edgeTypes, type FlowEdge } from './FloatingEdge';
import { nodeTypes, type BubbleNode } from './nodes';
import { ZoomControls } from './ZoomControls';

const Z = { hub: 3, major: 2, minor: 1 } as const;

export function FeatureCanvas() {
  const flow = useReactFlow();
  const graph = useMap((s) => s.graph)!;
  const selectedId = useMap((s) => s.selectedId);
  const hiddenGroups = useMap((s) => s.hiddenGroups);
  const search = useMap((s) => s.search);
  const connect = useMap((s) => s.connect);
  const pulses = useMap((s) => s.pulses);
  const initialLoad = useMap((s) => s.initialLoad);
  const leaving = useMap((s) => s.leaving);
  const freshEdgeIds = useMap((s) => s.freshEdgeIds);
  const theme = useUi((s) => s.theme);
  const isMobile = useMediaQuery('(max-width: 767px)');

  const byId = useMemo(() => new Map(graph.nodes.map((n) => [n.id, n])), [graph.nodes]);
  const isHidden = useCallback((n: FeatureNode) => n.size !== 'hub' && hiddenGroups.includes(n.group), [hiddenGroups]);

  // Which bubbles stay lit: the selection and its neighbours, or the search matches.
  const lit = useMemo(() => {
    if (selectedId && byId.has(selectedId)) return new Set([selectedId, ...neighbourIds(graph, selectedId)]);
    if (search.trim()) {
      const hits = searchNodes(graph, search, hiddenGroups, 100);
      return new Set(hits.map((h) => h.node.id));
    }
    return null;
  }, [graph, selectedId, search, hiddenGroups, byId]);

  const delays = useMemo(() => {
    const d = new Map<string, number>();
    let maj = 0;
    let min = 0;
    for (const n of graph.nodes) {
      if (n.size === 'hub') d.set(n.id, 0);
      else if (n.size === 'major') d.set(n.id, 0.12 + maj++ * 0.05);
      else d.set(n.id, 0.55 + min++ * 0.012);
    }
    return d;
    // Only the first render's order matters.
  }, []);

  // Reuse node objects whose inputs didn't change, so dragging one bubble doesn't
  // re-render the other sixty.
  const cache = useRef(new Map<string, { src: FeatureNode; key: string; rf: BubbleNode }>());
  const nodes = useMemo<BubbleNode[]>(() => {
    const next = new Map<string, { src: FeatureNode; key: string; rf: BubbleNode }>();
    const out = graph.nodes.map((n) => {
      const d = NODE_DIAMETER[n.size];
      const dimmed = lit ? !lit.has(n.id) : false;
      const hidden = isHidden(n);
      const selected = n.id === selectedId;
      const pulseAt = pulses[n.id];
      const isConnectSource = connect.active && connect.sourceId === n.id;
      const enterDelay = initialLoad ? (delays.get(n.id) ?? 0) : 0;
      const key = `${dimmed}|${hidden}|${selected}|${pulseAt}|${isConnectSource}|${enterDelay}`;
      const prev = cache.current.get(n.id);
      if (prev && prev.src === n && prev.key === key) {
        next.set(n.id, prev);
        return prev.rf;
      }
      const pos = n.position ?? { x: 0, y: 0 };
      const rf: BubbleNode = {
        id: n.id,
        type: n.size,
        position: { x: pos.x - d / 2, y: pos.y - d / 2 },
        width: d,
        height: d,
        measured: { width: d, height: d },
        data: { node: n, enterDelay, pulseAt, isConnectSource },
        hidden,
        selected,
        className: dimmed ? 'is-dimmed' : undefined,
        zIndex: selected ? 10 : Z[n.size],
        connectable: false,
        ariaLabel: `${n.label}${n.tagline ? `, ${n.tagline}` : ''}`,
      };
      next.set(n.id, { src: n, key, rf });
      return rf;
    });
    cache.current = next;
    // Bubbles removed from data/graph.json stay for a moment so they can fade out.
    for (const n of leaving?.nodes ?? []) {
      if (next.has(n.id)) continue;
      const d = NODE_DIAMETER[n.size];
      const pos = n.position ?? { x: 0, y: 0 };
      out.push({
        id: n.id,
        type: n.size,
        position: { x: pos.x - d / 2, y: pos.y - d / 2 },
        width: d,
        height: d,
        measured: { width: d, height: d },
        data: { node: n, enterDelay: 0, isConnectSource: false },
        hidden: isHidden(n),
        className: 'is-leaving',
        zIndex: 0,
        draggable: false,
        selectable: false,
        focusable: false,
        connectable: false,
      });
    }
    return out;
  }, [graph.nodes, lit, isHidden, selectedId, pulses, connect, initialLoad, delays, leaving]);

  const hub = graph.nodes.find((n) => n.size === 'hub')?.position ?? { x: 0, y: 0 };
  const neutral = theme === 'dark' ? 'rgba(255,255,255,0.17)' : 'rgba(30,35,52,0.24)';

  const edges = useMemo<FlowEdge[]>(() => {
    const fresh = new Set(freshEdgeIds);
    const gone = new Map((leaving?.nodes ?? []).map((n) => [n.id, n]));
    const leavingEdges = (leaving?.edges ?? []).filter((e) => !graph.edges.some((x) => x.id === e.id));
    const all = [...graph.edges.map((e) => ({ e, leaving: false })), ...leavingEdges.map((e) => ({ e, leaving: true }))];
    return all.map(({ e, leaving: isLeaving }) => {
      const s = byId.get(e.source) ?? gone.get(e.source);
      const t = byId.get(e.target) ?? gone.get(e.target);
      const hidden = !s || !t || isHidden(s) || isHidden(t);
      const active = !!selectedId && (e.source === selectedId || e.target === selectedId);
      const dimmed = lit ? (selectedId ? !active : !(lit.has(e.source) && lit.has(e.target))) : false;
      const colorNode = s && t ? (s.size === 'hub' ? t : s) : undefined;
      const groupColor = colorNode ? GROUPS[colorNode.group].color : '#8b7cf6';
      let color = neutral;
      if (e.kind === 'upsell') color = GROUPS.offers.color;
      else if (active) color = groupColor;
      else if (e.kind === 'link') color = withAlpha(groupColor, theme === 'dark' ? 0.6 : 0.75);
      return {
        id: e.id,
        source: e.source,
        target: e.target,
        type: 'floating',
        hidden,
        className: isLeaving ? 'is-leaving' : cn(dimmed && 'is-dimmed', fresh.has(e.id) && 'is-fresh') || undefined,
        zIndex: active ? 1 : 0,
        markerEnd: { type: MarkerType.ArrowClosed, width: 13, height: 13, color, strokeWidth: 1 },
        data: { kind: e.kind, color, active, hub, label: e.label, dimmed },
        selectable: false,
        focusable: false,
      } satisfies FlowEdge;
    });
  }, [graph.edges, byId, isHidden, selectedId, lit, neutral, theme, hub.x, hub.y, leaving, freshEdgeIds]);

  const onNodesChange = useCallback((changes: NodeChangeset<BubbleNode>) => {
    const { graph: g } = useMap.getState();
    if (!g) return;
    const moves: Array<{ id: string; position: { x: number; y: number } }> = [];
    for (const c of changes) {
      if (c.type !== 'position' || !c.position) continue;
      const n = getNode(g, c.id);
      if (!n) continue;
      const d = NODE_DIAMETER[n.size];
      moves.push({ id: c.id, position: { x: Math.round((c.position.x + d / 2) * 10) / 10, y: Math.round((c.position.y + d / 2) * 10) / 10 } });
    }
    useMap.getState().setLivePositions(moves);
  }, []);

  const onNodeClick: NodeMouseHandler<BubbleNode> = useCallback((_e, node) => {
    const s = useMap.getState();
    if (node.className === 'is-leaving') return;
    if (!s.connect.active) {
      s.select(node.id);
      revealNode(flow, node.id);
      return;
    }
    const from = s.connect.sourceId;
    if (!from) return s.setConnectSource(node.id);
    if (from === node.id) return s.setConnectSource(null);
    try {
      const { graph: next } = connectFeatures(s.graph!, from, node.id, 'link');
      const a = getNode(s.graph!, from)!;
      s.commit(next);
      s.pulse([from, node.id]);
      s.cancelConnect();
      toast.success(`Connected ${a.label} → ${node.data.node.label}`);
    } catch (err) {
      if (err instanceof GraphOpError) toast.error(err.message);
      else throw err;
    }
  }, [flow]);

  const onPaneClick = useCallback(() => {
    const s = useMap.getState();
    if (!s.connect.active) s.select(null);
  }, []);

  return (
    <div className={`absolute inset-0 ${connect.active ? 'connect-mode' : ''}`}>
      <div className="canvas-glow pointer-events-none absolute inset-0" />
      <ReactFlow<BubbleNode, FlowEdge>
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onNodesChange={onNodesChange}
        onNodeClick={onNodeClick}
        onPaneClick={onPaneClick}
        onNodeDragStart={() => useMap.getState().beginTransient()}
        onNodeDragStop={() => useMap.getState().endTransient()}
        forceColorMode={theme}
        fitView
        fitViewOptions={{ padding: fitPadding(), maxZoom: FIT_MAX_ZOOM }}
        minZoom={0.12}
        maxZoom={2.5}
        nodesConnectable={false}
        edgesFocusable={false}
        edgesReconnectable={false}
        elementsSelectable
        selectNodesOnDrag={false}
        nodeDragThreshold={2}
        deleteKeyCode={null}
        selectionKeyCode={null}
        multiSelectionKeyCode={null}
        zoomOnDoubleClick={false}
        attributionPosition="bottom-center"
      >
        <Background variant={BackgroundVariant.Dots} gap={26} size={1.3} color={theme === 'dark' ? 'rgba(255,255,255,0.075)' : 'rgba(15,18,28,0.13)'} />
        {!isMobile && (
          <MiniMap<BubbleNode>
            position="bottom-left"
            pannable
            zoomable
            nodeBorderRadius={999}
            nodeColor={(n) => {
              const node = n.data.node;
              return node.size === 'hub' ? '#8b7cf6' : withAlpha(GROUPS[node.group].color, node.size === 'major' ? 0.95 : 0.55);
            }}
            nodeStrokeWidth={0}
            bgColor={theme === 'dark' ? 'rgba(18,19,23,0.78)' : 'rgba(255,255,255,0.82)'}
            maskColor={theme === 'dark' ? 'rgba(8,9,11,0.55)' : 'rgba(240,240,244,0.6)'}
            maskStrokeColor={theme === 'dark' ? 'rgba(255,255,255,0.25)' : 'rgba(15,18,28,0.2)'}
            maskStrokeWidth={1.5}
            style={{ width: 184, height: 128, margin: 16, border: '1px solid var(--line)', boxShadow: 'var(--shadow)' }}
            ariaLabel="Mini map"
          />
        )}
        <ZoomControls />
      </ReactFlow>
    </div>
  );
}
