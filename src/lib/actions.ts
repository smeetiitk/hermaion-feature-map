import type { ReactFlowInstance } from '@xyflow/react';
import { getNode, removeFeature, sanitizeGraph } from '../../shared/graphOps';
import { withLayout } from '../../shared/layout';
import { GraphSchema } from '../../shared/types';
import { useMap } from '../store/mapStore';
import { useUi } from '../store/uiStore';
import { api } from './api';
import { downloadBlob, stamp } from './download';
import { exportPng } from './exportImage';
import { fitAll } from './focus';
import { animateRelayout } from './relayout';
import { toast } from './toast';

export function openAddDialog() {
  const { selectedId, graph } = useMap.getState();
  const sel = selectedId ? graph?.nodes.find((n) => n.id === selectedId) : undefined;
  useMap.getState().openDialog({ mode: 'add', connectTo: sel ? [sel.size === 'minor' && sel.parent ? sel.parent : sel.id] : [] });
}

export function deleteNode(id: string) {
  const { graph, commit } = useMap.getState();
  if (!graph) return;
  const node = getNode(graph, id);
  if (!node) return;
  try {
    const { graph: next, removed } = removeFeature(graph, id);
    const removedIds = new Set(removed.map((n) => n.id));
    const removedEdges = graph.edges.filter((e) => removedIds.has(e.source) || removedIds.has(e.target));
    commit(next);
    const extra = removed.length - 1;
    toast(`Deleted “${node.label}”${extra ? ` and ${extra} sub-feature${extra === 1 ? '' : 's'}` : ''}`, {
      action: { label: 'Undo', onClick: () => useMap.getState().restore(removed, removedEdges) },
      duration: 7000,
    });
  } catch (err) {
    toast.error((err as Error).message);
  }
}

export function relayout(rf: ReactFlowInstance) {
  animateRelayout(rf);
  toast('Re-laid out the map', { action: { label: 'Undo', onClick: () => useMap.getState().undo() }, duration: 5000 });
}

export async function exportImage(rf: ReactFlowInstance) {
  const id = toast.loading('Rendering PNG…');
  try {
    await exportPng(rf, useUi.getState().theme);
    toast.success('PNG exported', { id });
  } catch (err) {
    toast.error("Couldn't export the PNG", { id, description: (err as Error).message });
  }
}

export function exportJson() {
  const { graph } = useMap.getState();
  if (!graph) return;
  downloadBlob(new Blob([JSON.stringify(graph, null, 2)], { type: 'application/json' }), `hermaion-feature-map-${stamp()}.json`);
  toast.success('JSON exported');
}

export function importJson(rf: ReactFlowInstance) {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'application/json,.json';
  input.onchange = async () => {
    const file = input.files?.[0];
    if (!file) return;
    try {
      const raw = JSON.parse(await file.text());
      const parsed = GraphSchema.safeParse(raw);
      if (!parsed.success) {
        const issue = parsed.error.issues[0];
        throw new Error(`Not a feature-map file (${issue.path.join('.') || 'root'}: ${issue.message})`);
      }
      const graph = withLayout(sanitizeGraph(parsed.data));
      if (!graph.nodes.some((n) => n.size === 'hub')) throw new Error('The file has no hub bubble.');
      useMap.getState().commit(graph);
      useMap.getState().select(null);
      setTimeout(() => fitAll(rf, 600), 60);
      toast.success(`Imported ${graph.nodes.length} bubbles`, {
        action: { label: 'Undo', onClick: () => useMap.getState().undo() },
      });
    } catch (err) {
      toast.error("Couldn't import that file", { description: err instanceof SyntaxError ? 'The file is not valid JSON.' : (err as Error).message });
    }
  };
  input.click();
}

export async function resetToSeed(rf: ReactFlowInstance) {
  try {
    const seed = await api.getSeed();
    useMap.getState().commit(seed);
    useMap.getState().select(null);
    setTimeout(() => fitAll(rf, 600), 60);
    toast('Map reset to the seed data', { action: { label: 'Undo', onClick: () => useMap.getState().undo() }, duration: 7000 });
  } catch (err) {
    toast.error("Couldn't load the seed data", { description: (err as Error).message });
  }
}
