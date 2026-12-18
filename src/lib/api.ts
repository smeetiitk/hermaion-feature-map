import type { Graph } from '../../shared/types';

export class ApiError extends Error {
  constructor(
    message: string,
    public status?: number,
    public body?: Record<string, unknown>,
  ) {
    super(message);
  }
}

async function request<T>(input: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(input, init);
  } catch {
    throw new ApiError("Can't reach the dev server. Is `npm run dev` running?");
  }
  let body: Record<string, unknown> | undefined;
  try {
    body = await res.json();
  } catch {
    /* not JSON */
  }
  if (!res.ok) {
    const msg = typeof body?.error === 'string' ? body.error : `Request failed (${res.status})`;
    throw new ApiError(msg, res.status, body);
  }
  if (!body) throw new ApiError('The dev server sent an unexpected response.', res.status);
  return body as T;
}

/** Identifies this tab, so it can ignore the echo of its own saves. */
export const CLIENT_ID = Math.random().toString(36).slice(2, 10);

export const api = {
  getGraph: () => request<{ graph: Graph; hash: string; warnings: string[] }>('/api/graph'),
  getSeed: () => request<{ graph: Graph }>('/api/graph/seed').then((r) => r.graph),
  saveGraph: (graph: Graph, baseHash: string | null) =>
    request<{ hash: string }>('/api/graph', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ graph, baseHash, origin: CLIENT_ID }),
    }),
};
