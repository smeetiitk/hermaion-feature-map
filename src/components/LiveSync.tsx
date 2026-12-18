import { useReactFlow } from '@xyflow/react';
import { useEffect } from 'react';
import type { GraphErrorPayload, GraphUpdatePayload } from '../../shared/liveEvents';
import { api, ApiError, CLIENT_ID } from '../lib/api';
import { focusNode } from '../lib/focus';
import { toast } from '../lib/toast';
import { useMap, type ExternalChange } from '../store/mapStore';

/** Fetch the file again (after a reconnect) and apply whatever changed. */
async function refresh() {
  const s = useMap.getState();
  if (s.status !== 'ready') return void s.load();
  try {
    const { graph, hash } = await api.getGraph();
    useMap.getState().receiveExternal(graph, hash);
  } catch (err) {
    const e = err as ApiError;
    if (e.status === 422) useMap.getState().setFileError({ message: e.message, details: (e.body?.errors as string[]) ?? [] });
  }
}

function showFileError(problem: { message: string }) {
  toast.error('data/graph.json has a problem', {
    id: 'graph-error',
    description: `${problem.message} The map keeps showing the last valid version.`,
    duration: 10_000,
  });
}

/**
 * Keeps the map in step with data/graph.json. The dev server pushes every change over
 * Vite's websocket; this applies it (with animation) and says what changed.
 */
export function LiveSync() {
  const rf = useReactFlow();

  useEffect(() => {
    const hot = import.meta.hot;
    if (!hot) return;
    const onUpdate = (data: GraphUpdatePayload) => {
      if (data.origin === CLIENT_ID) return;
      toast.dismiss('graph-error');
      useMap.getState().receiveExternal(data.graph, data.hash, data.origin ? 'tab' : 'file');
    };
    const onError = (data: GraphErrorPayload) => {
      const s = useMap.getState();
      const problem = { message: data.message, details: data.errors };
      if (s.status === 'error') return useMap.setState({ loadError: { ...problem, kind: 'file' } });
      if (s.status !== 'ready') return;
      s.setFileError(problem);
      showFileError(problem);
    };
    // After a dropped connection, fetch the file again: changes may have been missed.
    let dropped = false;
    const onDisconnect = () => {
      dropped = true;
      useMap.getState().setLive('offline');
    };
    const onConnect = () => {
      useMap.getState().setLive('live');
      if (dropped) void refresh();
      dropped = false;
    };
    hot.on('graph:update', onUpdate);
    hot.on('graph:error', onError);
    hot.on('vite:ws:disconnect', onDisconnect);
    hot.on('vite:ws:connect', onConnect);
    return () => {
      hot.off('graph:update', onUpdate);
      hot.off('graph:error', onError);
      hot.off('vite:ws:disconnect', onDisconnect);
      hot.off('vite:ws:connect', onConnect);
    };
  }, []);

  // One toast per change (a burst of edits updates the same toast), with Show and Undo.
  useEffect(() => {
    const announce = (c: ExternalChange) => {
      const show = c.focusId
        ? {
            label: 'Show',
            onClick: () => {
              if (useMap.getState().graph?.nodes.some((n) => n.id === c.focusId)) focusNode(rf, c.focusId!);
            },
          }
        : undefined;
      const undo = { label: 'Undo', onClick: () => useMap.getState().undo() };
      if (c.origin === 'conflict') {
        toast(`data/graph.json changed while you were editing`, {
          id: `graph-change-${c.seq}`,
          description: "The file's version is shown. Undo puts yours back (and saves it).",
          action: undo,
          duration: 9000,
        });
        return;
      }
      toast(c.origin === 'tab' ? 'Synced from another tab' : c.title, {
        id: `graph-change-${c.seq}`,
        description: c.origin === 'tab' ? `${c.title} · ${c.detail}` : `data/graph.json · ${c.detail}`,
        action: show ?? undo,
        cancel: show ? undo : undefined,
        duration: 6500,
      });
    };
    return useMap.subscribe((s, prev) => {
      if (s.lastExternal && s.lastExternal !== prev.lastExternal) announce(s.lastExternal);
    });
  }, [rf]);

  return null;
}
