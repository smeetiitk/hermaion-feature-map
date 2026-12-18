import 'dotenv/config';
import { existsSync } from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { buildSeedGraph } from '../shared/seed';
import { GraphSchema } from '../shared/types';
import { handleChat, hasApiKey, MODEL } from './chat';
import { readGraph, writeGraph } from './graphStore';
import { DIST_DIR } from './paths';
import { deleteSession, loadSession } from './sessions';

const PORT = Number(process.env.PORT) || 8787;
const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '5mb' }));

const api = express.Router();

api.get('/health', (_req, res) => {
  res.json({ ok: true, model: MODEL, hasApiKey: hasApiKey() });
});

api.get('/graph', async (_req, res) => {
  res.json(await readGraph());
});

api.post('/graph', async (req, res) => {
  const parsed = GraphSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid graph', issues: parsed.error.issues.slice(0, 5) });
    return;
  }
  const saved = await writeGraph(parsed.data);
  res.json({ ok: true, version: saved.version, updatedAt: saved.updatedAt });
});

/** A fresh copy of the seed map (laid out), used by "Reset to seed". */
api.get('/graph/seed', (_req, res) => {
  res.json(buildSeedGraph());
});

api.get('/chat/:sessionId', async (req, res) => {
  try {
    const session = await loadSession(req.params.sessionId);
    res.json({ id: session.id, messages: session.messages });
  } catch {
    res.status(400).json({ error: 'Invalid session id' });
  }
});

api.delete('/chat/:sessionId', async (req, res) => {
  try {
    await deleteSession(req.params.sessionId);
    res.json({ ok: true });
  } catch {
    res.status(400).json({ error: 'Invalid session id' });
  }
});

api.post('/chat', handleChat);

// Served at both /graph and /api/graph so the REST API works with or without the dev proxy.
app.use('/api', api);
app.use(api);

// Production: serve the built client.
const production = process.env.NODE_ENV === 'production' || process.argv.includes('--production');
if (production && existsSync(DIST_DIR)) {
  app.use(express.static(DIST_DIR));
  app.get(/^(?!\/api\/).*/, (_req, res) => res.sendFile(path.join(DIST_DIR, 'index.html')));
}

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  console.error('[server] unhandled error', err);
  if (!res.headersSent) res.status(500).json({ error: 'Internal server error' });
});

app.listen(PORT, () => {
  console.log(`[server] API on http://localhost:${PORT}  (model ${MODEL}, API key ${hasApiKey() ? 'found' : 'MISSING — add ANTHROPIC_API_KEY to .env'})`);
});
