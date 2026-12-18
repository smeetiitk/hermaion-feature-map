import { create } from 'zustand';
import { describeDiff, diffGraphs, isEmptyDiff } from '../../shared/graphDiff';
import { placeMissing } from '../../shared/layout';
import type { FeatureEdge, FeatureNode, GroupId, Graph, Position } from '../../shared/types';
import { describeErrors } from '../../shared/validate';
import { api, ApiError } from '../lib/api';
import { easeInOutCubic, prefersReducedMotion } from '../lib/motion';
import { toast } from '../lib/toast';

const HISTORY_LIMIT = 80;
const SAVE_DELAY = 500;
const LEAVE_MS = 340;
const MOVE_MS = 650;
const FILE_LOG_LIMIT = 4;
/** File changes this close together, with no edits in the app between them, count as one change. */
const BURST_MS = 20_000;

export type SaveState = 'idle' | 'saving' | 'saved' | 'error';
export type DialogState = { mode: 'add'; connectTo?: string[] } | { mode: 'edit'; id: string } | null;
/** Where an outside change came from: the file on disk, another tab, or a save that clashed with the file. */
export type ExternalOrigin = 'file' | 'tab' | 'conflict';

export interface FileProblem {
  message: string;
  details: string[];
}

export interface ExternalChange {
  /** Stays the same while one burst of file edits keeps coming in. */
  seq: number;
  at: number;
  origin: ExternalOrigin;
  title: string;
  detail: string;
  /** The bubble to fly to when the user clicks "Show". */
  focusId?: string;
}

interface MapState {
  graph: Graph | null;
  status: 'loading' | 'ready' | 'error';
  loadError?: FileProblem & { kind: 'file' | 'server' };
  past: Graph[];
  future: Graph[];
  /** Graph before a drag / animation started, committed to history at the end. */
  pending: Graph | null;
  /** Fingerprint of data/graph.json as the app last saw it. */
  hash: string | null;
  /** Whether the dev server's websocket is connected, so file changes arrive live. */
  live: 'live' | 'offline';
  /** data/graph.json currently fails validation; the map shows the last valid version. */
  fileError: FileProblem | null;
  /** Bubbles and connections that were just removed, kept on screen while they fade out. */
  leaving: { nodes: FeatureNode[]; edges: FeatureEdge[] } | null;
  /** Connections added by the latest outside change (they fade in). */
  freshEdgeIds: string[];
  lastExternal: ExternalChange | null;
  /** Recent changes that came from data/graph.json, newest first. */
  fileLog: ExternalChange[];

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
  restore: (nodes: FeatureNode[], edges: FeatureEdge[]) => void;
  /** Apply a new version of data/graph.json, animating the difference. */
  receiveExternal: (graph: Graph, hash: string, origin?: ExternalOrigin) => void;
  setFileError: (problem: FileProblem | null) => void;
  setLive: (live: 'live' | 'offline') => void;
}

/* ---------- persistence: debounced saves to data/graph.json ---------- */

let saveTimer: ReturnType<typeof setTimeout> | null = null;
let dirty = false;
let saving = false;
let lastSaveErrorToast = 0;

async function flushSave() {
  saveTimer = null;
  if (saving || !dirty) return;
  const { graph, hash } = useMap.getState();
  if (!graph) return;
  dirty = false;
  saving = true;
  let ok = false;
  useMap.setState({ saveState: 'saving' });
  try {
    const res = await api.saveGraph(graph, hash);
    ok = true;
    // A file change may have landed while the request was in flight; its hash wins.
    if (useMap.getState().hash === hash) useMap.setState({ hash: res.hash });
    useMap.setState({ saveState: dirty ? 'saving' : 'saved' });
  } catch (err) {
    const e = err as ApiError;
    const body = e.body ?? {};
    if (e.status === 409 && body.graph && typeof body.hash === 'string') {
      // Someone (usually Claude Code) edited the file first. The file wins; the app's
      // version stays one Undo away.
      useMap.getState().receiveExternal(body.graph as Graph, body.hash, 'conflict');
    } else if (e.status === 409) {
      dirty = true;
      const details = Array.isArray(body.errors) ? (body.errors as string[]) : [];
      useMap.setState({ saveState: 'error', fileError: { message: describeErrors(details) || e.message, details } });
      toast.error('Not saved: data/graph.json has problems', {
        id: 'graph-error',
        description: 'Your change is kept here. Fix the file and the map reloads it.',
      });
    } else {
      dirty = true;
      useMap.setState({ saveState: 'error' });
      if (Date.now() - lastSaveErrorToast > 8000) {
        lastSaveErrorToast = Date.now();
        toast.error("Couldn't save the map", { description: e.message });
      }
    }
  } finally {
    saving = false;
    if (ok && dirty) scheduleSave(0);
  }
}

export function scheduleSave(delay = SAVE_DELAY) {
  dirty = true;
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(flushSave, delay);
}

function cancelSave() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = null;
  dirty = false;
}

export function retrySave() {
  scheduleSave(0);
}

/* ---------- move animation for outside changes ---------- */

let tween: { token: number; targets: Map<string, Position> } | null = null;
let tweenSeq = 0;
/** An outside change that arrived mid-drag; applied when the drag ends. */
let queued: { graph: Graph; hash: string; origin: ExternalOrigin } | null = null;
let externalSeq = 0;
/** Bumped by every change made in the app, so a burst of file edits ends when the user edits. */
let historySeq = 0;
let burst: { seq: number; base: Graph; at: number; historySeq: number; origin: ExternalOrigin } | null = null;

/** Jump any gliding bubbles to where they're heading. */
function settleTween() {
  if (!tween) return;
  const { targets } = tween;
  tween = null;
  const g = useMap.getState().graph;
  if (g) useMap.setState({ graph: applyTargets(g, targets) });
}

function runTween(from: Map<string, Position>, targets: Map<string, Position>) {
  const token = ++tweenSeq;
  tween = { token, targets };
  const t0 = performance.now();
  const frame = (now: number) => {
    if (tween?.token !== token) return;
    const t = Math.min(1, (now - t0) / MOVE_MS);
    const k = easeInOutCubic(t);
    const g = useMap.getState().graph;
    if (!g) return;
    const nodes = g.nodes.map((n) => {
      const a = from.get(n.id);
      const b = targets.get(n.id);
      if (!a || !b) return n;
      return { ...n, position: t === 1 ? b : { x: Math.round((a.x + (b.x - a.x) * k) * 10) / 10, y: Math.round((a.y + (b.y - a.y) * k) * 10) / 10 } };
    });
    useMap.setState({ graph: { ...g, nodes } });
    if (t < 1) requestAnimationFrame(frame);
    else tween = null;
  };
  requestAnimationFrame(frame);
}

const applyTargets = (g: Graph, targets: Map<string, Position>): Graph => ({
  ...g,
  nodes: g.nodes.map((n) => (targets.has(n.id) ? { ...n, position: targets.get(n.id) } : n)),
});

/**
 * A commit landed while bubbles were gliding: put them at their destinations, in both
 * the graph going into history and the new one (unless the caller moved them itself).
 */
function landTween(current: Graph, next: Graph): { current: Graph; next: Graph } {
  if (!tween) return { current, next };
  const { targets } = tween;
  tween = null;
  const mid = new Map(current.nodes.map((n) => [n.id, n.position]));
  const untouched = new Map([...targets].filter(([id]) => {
    const p = mid.get(id);
    const n = next.nodes.find((x) => x.id === id);
    return p && n?.position?.x === p.x && n.position.y === p.y;
  }));
  return { current: applyTargets(current, targets), next: applyTargets(next, untouched) };
}

/* ---------- store ---------- */

export const useMap = create<MapState>((set, get) => ({
  graph: null,
  status: 'loading',
  past: [],
  future: [],
  pending: null,
  hash: null,
  live: import.meta.hot ? 'live' : 'offline',
  fileError: null,
  leaving: null,
  freshEdgeIds: [],
  lastExternal: null,
  fileLog: [],
  selectedId: null,
  hiddenGroups: [],
  search: '',
  connect: { active: false, sourceId: null },
  pulses: {},
  initialLoad: true,
  saveState: 'idle',
  dialog: null,

  load: async () => {
    set({ status: 'loading', loadError: undefined });
    try {
      const { graph, hash } = await api.getGraph();
      set({ graph: placeMissing(graph), hash, status: 'ready', saveState: 'saved', fileError: null, past: [], future: [], initialLoad: true });
      setTimeout(() => set({ initialLoad: false }), 2500);
    } catch (err) {
      const e = err as ApiError;
      const details = Array.isArray(e.body?.errors) ? (e.body.errors as string[]) : [];
      set({ status: 'error', loadError: { message: e.message, details, kind: e.status === 422 ? 'file' : 'server' } });
    }
  },

  commit: (next, opts = {}) => {
    const { past } = get();
    let { graph } = get();
    if (!graph || graph === next) return;
    ({ current: graph, next } = landTween(graph, next));
    const history = opts.history ?? true;
    historySeq++;
    const { selectedId } = get();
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
    settleTween();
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
    if (moved) historySeq++;
    set({ pending: null, ...(moved ? { past: [...past, pending].slice(-HISTORY_LIMIT), future: [] } : {}) });
    if (queued) {
      // The file changed during the drag: it wins, and the drag stays in the undo history.
      const q = queued;
      queued = null;
      get().receiveExternal(q.graph, q.hash, q.origin);
    } else if (moved) scheduleSave();
  },

  undo: () => {
    settleTween();
    const { graph, past, future, selectedId } = get();
    if (!graph || !past.length) return;
    historySeq++;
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
    settleTween();
    const { graph, past, future, selectedId } = get();
    if (!graph || !future.length) return;
    historySeq++;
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
    if (!ids.length) return;
    const now = Date.now();
    const pulses = { ...get().pulses };
    for (const id of ids) pulses[id] = now;
    set({ pulses });
  },
  openDialog: (d) => set({ dialog: d }),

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

  receiveExternal: (incoming, hash, origin = 'file') => {
    const s = get();
    if (s.status !== 'ready' || !s.graph) {
      // The map couldn't load before (e.g. the file was broken); it can now.
      set({
        graph: placeMissing(incoming),
        hash,
        status: 'ready',
        loadError: undefined,
        fileError: null,
        saveState: 'saved',
        past: [],
        future: [],
        selectedId: null,
        initialLoad: true,
      });
      setTimeout(() => set({ initialLoad: false }), 2500);
      return;
    }
    if (hash === s.hash) {
      if (s.fileError) set({ fileError: null });
      return;
    }
    if (s.pending) {
      queued = { graph: incoming, hash, origin };
      return;
    }

    cancelSave();
    settleTween();
    const prev = get().graph!;
    const keep = new Map(prev.nodes.flatMap((n) => (n.position ? [[n.id, n.position] as const] : [])));
    const next = placeMissing(incoming, keep);
    const diff = diffGraphs(prev, next);
    if (isEmptyDiff(diff)) {
      set({ hash, fileError: null, saveState: 'saved', graph: next });
      return;
    }

    // Moved bubbles glide from where they were, removed ones fade out, new ones pop in.
    const from = new Map<string, Position>();
    const targets = new Map<string, Position>();
    if (!prefersReducedMotion()) {
      for (const n of prev.nodes) if (n.position) from.set(n.id, n.position);
      for (const id of diff.movedIds) {
        const b = next.nodes.find((n) => n.id === id)?.position;
        if (b && from.has(id)) targets.set(id, b);
      }
      for (const n of diff.changedNodes) {
        const a = from.get(n.id);
        if (a && n.position && (a.x !== n.position.x || a.y !== n.position.y)) targets.set(n.id, n.position);
      }
    }
    const start = targets.size ? { ...next, nodes: next.nodes.map((n) => (targets.has(n.id) ? { ...n, position: from.get(n.id) } : n)) } : next;

    const removedIds = new Set(diff.removedNodes.map((n) => n.id));
    const leaving = diff.removedNodes.length || diff.removedEdges.length ? { nodes: diff.removedNodes, edges: diff.removedEdges } : null;

    // Claude Code often edits the file in a few steps: report (and undo) them as one change.
    const now = Date.now();
    const merge = !!burst && origin !== 'conflict' && burst.origin === origin && burst.historySeq === historySeq && now - burst.at < BURST_MS;
    const base = merge ? burst!.base : prev;
    const total = merge ? diffGraphs(base, next) : diff;
    burst = { seq: merge ? burst!.seq : ++externalSeq, base, at: now, historySeq, origin };
    const { title, detail } = isEmptyDiff(total) ? { title: 'Change undone in the file', detail: 'Back to how it was' } : describeDiff(total);
    const focusId = (total.addedNodes[0] ?? total.changedNodes[0] ?? diff.addedNodes[0] ?? diff.changedNodes[0])?.id ?? total.addedEdges[0]?.target ?? total.movedIds[0];
    const change: ExternalChange = { seq: burst.seq, at: now, origin, title, detail, focusId };
    const { selectedId, dialog, connect } = s;

    set({
      graph: start,
      hash,
      fileError: null,
      saveState: 'saved',
      past: merge ? s.past : [...s.past, prev].slice(-HISTORY_LIMIT),
      future: [],
      selectedId: selectedId && !removedIds.has(selectedId) ? selectedId : null,
      dialog: dialog?.mode === 'edit' && removedIds.has(dialog.id) ? null : dialog,
      connect: connect.sourceId && removedIds.has(connect.sourceId) ? { active: false, sourceId: null } : connect,
      leaving,
      freshEdgeIds: diff.addedEdges.map((e) => e.id),
      lastExternal: change,
      fileLog: origin === 'tab' ? s.fileLog : [change, ...s.fileLog.filter((c) => c.seq !== change.seq)].slice(0, FILE_LOG_LIMIT),
    });
    get().pulse([...diff.addedNodes, ...diff.changedNodes].map((n) => n.id));
    if (leaving) setTimeout(() => get().leaving === leaving && set({ leaving: null }), LEAVE_MS);
    if (targets.size) runTween(from, targets);
  },

  setFileError: (problem) => set({ fileError: problem }),
  setLive: (live) => set({ live }),
}));

export const selectNode = (id: string | null) => (s: MapState) => (id ? s.graph?.nodes.find((n) => n.id === id) : undefined);
