import type { Graph } from './types.ts';

/** Sent over Vite's websocket when data/graph.json changes and is valid. */
export interface GraphUpdatePayload {
  graph: Graph;
  hash: string;
  /** Set when a browser tab saved the change; that tab ignores its own echo. */
  origin?: string;
  warnings: string[];
}

/** Sent when data/graph.json changes but can't be used (bad JSON, schema errors…). */
export interface GraphErrorPayload {
  hash: string;
  errors: string[];
  message: string;
}

declare module 'vite/types/customEvent.d.ts' {
  interface CustomEventMap {
    'graph:update': GraphUpdatePayload;
    'graph:error': GraphErrorPayload;
  }
}
