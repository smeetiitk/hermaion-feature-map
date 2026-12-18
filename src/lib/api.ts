import type { ChatMessage, ChatStreamEvent, Graph } from '../../shared/types';

export class ApiError extends Error {
  constructor(
    message: string,
    public status?: number,
  ) {
    super(message);
  }
}

async function json<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    try {
      const body = await res.json();
      if (typeof body?.message === 'string') msg = body.message;
      else if (typeof body?.error === 'string') msg = body.error;
    } catch {
      /* not JSON */
    }
    throw new ApiError(msg, res.status);
  }
  return res.json() as Promise<T>;
}

async function request<T>(input: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(input, init);
  } catch (err) {
    if ((err as Error).name === 'AbortError') throw err;
    throw new ApiError("Can't reach the server. Is `npm run dev` running?");
  }
  return json<T>(res);
}

export const api = {
  health: () => request<{ ok: boolean; model: string; hasApiKey: boolean }>('/api/health'),
  getGraph: () => request<Graph>('/api/graph'),
  getSeed: () => request<Graph>('/api/graph/seed'),
  saveGraph: (graph: Graph) =>
    request<{ ok: boolean; version: number }>('/api/graph', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(graph),
    }),
  getChat: (sessionId: string) => request<{ id: string; messages: ChatMessage[] }>(`/api/chat/${encodeURIComponent(sessionId)}`),
};

/** POST /api/chat and yield each server-sent event as it arrives. */
export async function* streamChat(
  body: { sessionId: string; message: string; graph: Graph; focusNodeId?: string | null },
  signal: AbortSignal,
): AsyncGenerator<ChatStreamEvent> {
  let res: Response;
  try {
    res = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
      body: JSON.stringify(body),
      signal,
    });
  } catch (err) {
    if ((err as Error).name === 'AbortError') throw err;
    throw new ApiError("Can't reach the server. Is `npm run dev` running?");
  }
  if (!res.ok || !res.body) await json(res);

  const reader = res.body!.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let idx: number;
    while ((idx = buffer.indexOf('\n\n')) !== -1) {
      const raw = buffer.slice(0, idx);
      buffer = buffer.slice(idx + 2);
      const data = raw
        .split('\n')
        .filter((l) => l.startsWith('data:'))
        .map((l) => l.slice(5).trimStart())
        .join('\n');
      if (!data) continue; // keep-alive comment
      try {
        yield JSON.parse(data) as ChatStreamEvent;
      } catch {
        /* ignore malformed event */
      }
    }
  }
}
