import { create } from 'zustand';
import { sanitizeGraph } from '../../shared/graphOps';
import { withLayout } from '../../shared/layout';
import type { FeatureEdge, FeatureNode, GroupId, Graph, Position } from '../../shared/types';
import { api } from '../lib/api';
import { toast } from '../lib/toast';

const HISTORY_LIMIT = 80;
const SAVE_DELAY = 500;

export type SaveState = 'idle' | 'saving' | 'saved' | 'error';
export type DialogState = { mode: 'add'; connectTo?: string[] } | { mode: 'edit'; id: string } | null;

interface MapState {
  graph: Graph | null;
  status: 'loading' | 'ready' | 'error';
  loadError?: string;
  past: Graph[];
  future: Graph[];
  /** Graph before a drag / animation started, committed to history at the end. */
  pending: Graph | null;

  selectedId: string | null;
  hiddenGroups: GroupId[];
  search: string;
  connect: { active: boolean; sourceId: string | null };
  /** id -> timestamp of the last pulse request */
  pulses: Record<string, number>;
  /** ids that should play the entrance animation on mount */
  initialLoad: boolean;
  saveState: SaveState;
  dialog: DialogState;
  hasApiKey: boolean | null;

  load: () => Promise<void>;
  commit: (next: Graph, opts?: { history?: boolean; save?: boolean }) => void;
  setLivePositions: (moves: Array<{ id: string; position: Position }>) => void;
  beginTransient: () => void;
  endTransient: () => void;
  undo: () => void;
  redo: () => void;
  select: (id: string | null) => void;
  setSearch: (q: string) => void;
  toggleGroup: (g: GroupId) => void;
  showAllGroups: () => void;
  startConnect: () => void;
  cancelConnect: () => void;
  setConnectSource: (id: string | null) => void;
  pulse: (ids: string[]) => void;
  openDialog: (d: DialogState) => void;
  applyServerGraph: (server: Graph, touchedIds: string[]) => void;
  restore: (nodes: FeatureNode[], edges: FeatureEdge[]) => void;
}

/* ---------- persistence (debounced, pausable while Claude is answering) ---------- */

let saveTimer: ReturnType<typeof setTimeout> | null = null;
let savesPaused = false;
let dirty = false;
let lastSaveErrorToast = 0;

async function flushSave() {
  saveTimer = null;
  const graph = useMap.getState().graph;
  if (!graph || savesPaused) return;
  dirty = false;
  useMap.setState({ saveState: 'saving' });
  try {
    await api.saveGraph(graph);
    useMap.setState({ saveState: dirty ? 'saving' : 'saved' });
  } catch (err) {
    dirty = true;
    useMap.setState({ saveState: 'error' });
    if (Date.now() - lastSaveErrorToast > 8000) {
      lastSaveErrorToast = Date.now();
      toast.error("Couldn't save the map", { description: (err as Error).message });
    }
  }
}

export function scheduleSave(delay = SAVE_DELAY) {
  dirty = true;
  if (savesPaused) return;
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(flushSave, delay);
}

/** While a chat request is in flight the server owns the graph; queue local saves. */
export function pauseSaves(paused: boolean, opts: { serverHasLatest?: boolean } = {}) {
  savesPaused = paused;
  if (paused) {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = null;
    if (opts.serverHasLatest) dirty = false;
  } else if (dirty) {
    scheduleSave(50);
  }
}

export function retrySave() {
  scheduleSave(0);
}

/* ---------- store ---------- */

const sameGraph = (a: Graph, b: Graph) => a === b;

export const useMap = create<MapState>((set, get) => ({
  graph: null,
  status: 'loading',
  past: [],
  future: [],
  pending: null,
  selectedId: null,
  hiddenGroups: [],
  search: '',
  connect: { active: false, sourceId: null },
  pulses: {},
  initialLoad: true,
  saveState: 'idle',
  dialog: null,
  hasApiKey: null,

  load: async () => {
    set({ status: 'loading', loadError: undefined });
    try {
      const graph = await api.getGraph();
      const laidOut = withLayout(sanitizeGraph(graph));
      set({ graph: laidOut, status: 'ready', saveState: 'saved' });
      if (laidOut !== graph) scheduleSave();
      setTimeout(() => set({ initialLoad: false }), 2500);
    } catch (err) {
      set({ status: 'error', loadError: (err as Error).message });
    }
    api
      .health()
      .then((h) => set({ hasApiKey: h.hasApiKey }))
      .catch(() => set({ hasApiKey: null }));
  },

  commit: (next, opts = {}) => {
    const { graph, past, selectedId } = get();
    if (!graph || sameGraph(graph, next)) return;
    const history = opts.history ?? true;
    const stillExists = selectedId && next.nodes.some((n) => n.id === selectedId);
    set({
      graph: next,
      past: history ? [...past, graph].slice(-HISTORY_LIMIT) : past,
      future: history ? [] : get().future,
      selectedId: stillExists ? selectedId : null,
    });
    if (opts.save ?? true) scheduleSave();
  },

  setLivePositions: (moves) => {
    const { graph } = get();
    if (!graph || !moves.length) return;
    const byId = new Map(moves.map((m) => [m.id, m.position]));
    set({
      graph: { ...graph, nodes: graph.nodes.map((n) => (byId.has(n.id) ? { ...n, position: byId.get(n.id)! } : n)) },
    });
  },

  beginTransient: () => {
    const { graph, pending } = get();
    if (graph && !pending) set({ pending: graph });
  },

  endTransient: () => {
    const { graph, pending, past } = get();
    if (!graph || !pending) return;
    const moved = graph.nodes.some((n, i) => {
      const before = pending.nodes[i];
      return !before || before.id !== n.id || before.position?.x !== n.position?.x || before.position?.y !== n.position?.y;
    });
    set({ pending: null, ...(moved ? { past: [...past, pending].slice(-HISTORY_LIMIT), future: [] } : {}) });
    if (moved) scheduleSave();
  },

  undo: () => {
    const { graph, past, future, selectedId } = get();
    if (!graph || !past.length) return;
    const prev = past[past.length - 1];
    set({
      graph: prev,
      past: past.slice(0, -1),
      future: [graph, ...future].slice(0, HISTORY_LIMIT),
      selectedId: selectedId && prev.nodes.some((n) => n.id === selectedId) ? selectedId : null,
    });
    scheduleSave();
  },

  redo: () => {
    const { graph, past, future, selectedId } = get();
    if (!graph || !future.length) return;
    const next = future[0];
    set({
      graph: next,
      past: [...past, graph].slice(-HISTORY_LIMIT),
      future: future.slice(1),
      selectedId: selectedId && next.nodes.some((n) => n.id === selectedId) ? selectedId : null,
    });
    scheduleSave();
  },

  select: (id) => set({ selectedId: id }),
  setSearch: (q) => set({ search: q }),
  toggleGroup: (g) => {
    const { hiddenGroups, selectedId, graph } = get();
    const next = hiddenGroups.includes(g) ? hiddenGroups.filter((x) => x !== g) : [...hiddenGroups, g];
    const sel = graph?.nodes.find((n) => n.id === selectedId);
    set({ hiddenGroups: next, selectedId: sel && next.includes(sel.group) ? null : selectedId });
  },
  showAllGroups: () => set({ hiddenGroups: [] }),
  startConnect: () => set({ connect: { active: true, sourceId: get().selectedId } }),
  cancelConnect: () => set({ connect: { active: false, sourceId: null } }),
  setConnectSource: (id) => set({ connect: { active: true, sourceId: id } }),
  pulse: (ids) => {
    const now = Date.now();
    const pulses = { ...get().pulses };
    for (const id of ids) pulses[id] = now;
    set({ pulses });
  },
  openDialog: (d) => set({ dialog: d }),

  applyServerGraph: (server, touchedIds) => {
    const { graph } = get();
    if (!graph) return;
    // Keep any positions the user changed locally while Claude was working.
    const local = new Map(graph.nodes.map((n) => [n.id, n.position]));
    const merged = withLayout({
      ...server,
      nodes: server.nodes.map((n) => (local.get(n.id) ? { ...n, position: local.get(n.id) } : n)),
    });
    get().commit(merged);
    get().pulse(touchedIds);
  },

  restore: (nodes, edges) => {
    const { graph } = get();
    if (!graph) return;
    const ids = new Set(graph.nodes.map((n) => n.id));
    const addNodes = nodes.filter((n) => !ids.has(n.id));
    addNodes.forEach((n) => ids.add(n.id));
    const edgeIds = new Set(graph.edges.map((e) => e.id));
    const addEdges = edges.filter((e) => !edgeIds.has(e.id) && ids.has(e.source) && ids.has(e.target));
    get().commit({ ...graph, nodes: [...graph.nodes, ...addNodes], edges: [...graph.edges, ...addEdges] });
    get().pulse(addNodes.map((n) => n.id));
  },
}));

export const selectNode = (id: string | null) => (s: MapState) => (id ? s.graph?.nodes.find((n) => n.id === id) : undefined);
