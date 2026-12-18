import { create } from 'zustand';
import type { ChatAction, ChatMessage, ChatPart } from '../../shared/types';
import { api, ApiError, streamChat } from '../lib/api';
import { toast } from '../lib/toast';
import { pauseSaves, useMap } from './mapStore';

const SESSION_KEY = 'hm-chat-session';

function newSessionId() {
  return crypto.randomUUID();
}

function readSessionId(): string {
  try {
    const existing = localStorage.getItem(SESSION_KEY);
    if (existing && /^[a-zA-Z0-9-]{8,64}$/.test(existing)) return existing;
    const id = newSessionId();
    localStorage.setItem(SESSION_KEY, id);
    return id;
  } catch {
    return newSessionId();
  }
}

export type ChatStatus = 'thinking' | 'writing' | 'tool' | null;

interface ChatState {
  sessionId: string;
  messages: ChatMessage[];
  historyLoaded: boolean;
  streaming: boolean;
  status: ChatStatus;
  draft: string;
  /** The user closed the "Talking about" chip for this bubble id. */
  focusDismissedFor: string | null;
  /** Bumped to ask the input to take focus. */
  inputFocusTick: number;

  loadHistory: () => Promise<void>;
  setDraft: (draft: string) => void;
  focusInput: () => void;
  dismissFocus: (id: string | null) => void;
  send: (text: string) => Promise<void>;
  stop: () => void;
  newChat: () => void;
}

let controller: AbortController | null = null;

function appendText(parts: ChatPart[], text: string): ChatPart[] {
  const last = parts[parts.length - 1];
  if (last?.type === 'text') return [...parts.slice(0, -1), { type: 'text', text: last.text + text }];
  return [...parts, { type: 'text', text }];
}

function describeAction(a: ChatAction): string {
  const verb = { added: 'Added', connected: 'Connected', updated: 'Updated', removed: 'Removed' }[a.kind];
  return `${verb} ${a.label}`;
}

export const useChat = create<ChatState>((set, get) => ({
  sessionId: readSessionId(),
  messages: [],
  historyLoaded: false,
  streaming: false,
  status: null,
  draft: '',
  focusDismissedFor: null,
  inputFocusTick: 0,

  loadHistory: async () => {
    try {
      const { messages } = await api.getChat(get().sessionId);
      set({ messages, historyLoaded: true });
    } catch {
      set({ historyLoaded: true });
    }
  },

  setDraft: (draft) => set({ draft }),
  focusInput: () => set({ inputFocusTick: get().inputFocusTick + 1 }),
  dismissFocus: (id) => set({ focusDismissedFor: id }),

  send: async (raw) => {
    const text = raw.trim();
    if (!text || get().streaming) return;
    const map = useMap.getState();
    const graph = map.graph;
    if (!graph) return;

    const focusId = map.selectedId && get().focusDismissedFor !== map.selectedId ? map.selectedId : null;
    const focusNode = focusId ? graph.nodes.find((n) => n.id === focusId) : undefined;
    const now = new Date().toISOString();
    const userMsg: ChatMessage = {
      id: crypto.randomUUID(),
      role: 'user',
      parts: [{ type: 'text', text }],
      createdAt: now,
      ...(focusNode ? { focus: { id: focusNode.id, label: focusNode.label } } : {}),
    };
    const assistantId = `pending-${userMsg.id}`;
    const assistant: ChatMessage = { id: assistantId, role: 'assistant', parts: [], createdAt: now };
    set({ messages: [...get().messages, userMsg, assistant], streaming: true, status: 'thinking', draft: '' });

    const patch = (fn: (m: ChatMessage) => ChatMessage) =>
      set({ messages: get().messages.map((m) => (m.id === assistantId ? fn(m) : m)) });

    controller = new AbortController();
    // The request carries the full graph, so the server has the latest copy.
    pauseSaves(true, { serverHasLatest: true });
    let refreshChain = Promise.resolve();
    try {
      for await (const ev of streamChat({ sessionId: get().sessionId, message: text, graph, focusNodeId: focusId }, controller.signal)) {
        switch (ev.type) {
          case 'status':
            set({ status: ev.status });
            break;
          case 'text':
            set({ status: 'writing' });
            patch((m) => ({ ...m, parts: appendText(m.parts, ev.text) }));
            break;
          case 'action':
            patch((m) => ({ ...m, parts: [...m.parts, { type: 'action', action: ev.action }] }));
            break;
          case 'graph_changed': {
            const touched = ev.touchedIds;
            refreshChain = refreshChain.then(async () => {
              try {
                const server = await api.getGraph();
                useMap.getState().applyServerGraph(server, touched);
              } catch (err) {
                toast.error("Claude changed the map but it couldn't be reloaded", { description: (err as Error).message });
              }
            });
            break;
          }
          case 'done':
            patch(() => ({ ...ev.message, id: assistantId }));
            break;
          case 'error':
            patch((m) => ({ ...m, status: 'error', error: ev.error }));
            toast.error('Claude ran into a problem', { description: ev.error });
            break;
        }
      }
    } catch (err) {
      if ((err as Error).name === 'AbortError') {
        patch((m) => ({ ...m, status: 'stopped' }));
      } else {
        const message = err instanceof ApiError ? err.message : 'The chat request failed.';
        patch((m) => ({ ...m, status: 'error', error: message }));
        toast.error('Chat failed', { description: message });
      }
    } finally {
      await refreshChain;
      controller = null;
      set({ streaming: false, status: null });
      pauseSaves(false);
      const last = get().messages.find((m) => m.id === assistantId);
      const actions = last?.parts.filter((p): p is { type: 'action'; action: ChatAction } => p.type === 'action') ?? [];
      if (actions.length && !document.hasFocus()) document.title = `● ${describeAction(actions[0].action)} · Hermaion Labs`;
    }
  },

  stop: () => controller?.abort(),

  newChat: () => {
    if (get().streaming) get().stop();
    const id = newSessionId();
    try {
      localStorage.setItem(SESSION_KEY, id);
    } catch {
      /* ignore */
    }
    set({ sessionId: id, messages: [], draft: '', historyLoaded: true });
  },
}));

if (typeof window !== 'undefined') {
  window.addEventListener('focus', () => {
    if (document.title.startsWith('●')) document.title = 'Hermaion Labs · Feature Map';
  });
}
