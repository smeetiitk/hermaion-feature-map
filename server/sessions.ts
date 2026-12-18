import { promises as fs } from 'node:fs';
import path from 'node:path';
import type Anthropic from '@anthropic-ai/sdk';
import type { ChatMessage } from '../shared/types';
import { createQueue, readJson, writeJsonAtomic } from './fsUtil';
import { SESSIONS_DIR } from './paths';

/**
 * A chat session keeps two histories:
 *  - `messages`: what the UI shows (text + inline action cards)
 *  - `transcript`: the exact API conversation, append-only, so Claude's thinking
 *    blocks stay valid from turn to turn (never edit earlier turns).
 */
export interface Session {
  id: string;
  createdAt: string;
  updatedAt: string;
  messages: ChatMessage[];
  transcript: Anthropic.Beta.Messages.BetaMessageParam[];
  /** Hash of the map text Claude last received in full. */
  lastMapHash?: string;
}

const ID_RE = /^[a-zA-Z0-9-]{8,64}$/;
const enqueue = createQueue();

function fileFor(id: string): string {
  if (!ID_RE.test(id)) throw new Error('Invalid session id');
  return path.join(SESSIONS_DIR, `${id}.json`);
}

export async function loadSession(id: string): Promise<Session> {
  const existing = await readJson<Session>(fileFor(id));
  if (existing) return existing;
  const now = new Date().toISOString();
  return { id, createdAt: now, updatedAt: now, messages: [], transcript: [] };
}

export function saveSession(session: Session): Promise<void> {
  session.updatedAt = new Date().toISOString();
  const snapshot = structuredClone(session);
  return enqueue(() => writeJsonAtomic(fileFor(session.id), snapshot));
}

export function deleteSession(id: string): Promise<void> {
  return enqueue(async () => {
    await fs.rm(fileFor(id), { force: true });
  });
}
