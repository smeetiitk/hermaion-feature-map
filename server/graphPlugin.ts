import { createHash } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { isIP } from 'node:net';
import path from 'node:path';
import type { Plugin, ViteDevServer } from 'vite';
import { describeDiff, diffGraphs, isEmptyDiff } from '../shared/graphDiff.ts';
import { formatGraph } from '../shared/graphFormat.ts';
import type { GraphErrorPayload, GraphUpdatePayload } from '../shared/liveEvents.ts';
import { buildSeedGraph } from '../shared/seed.ts';
import type { Graph } from '../shared/types.ts';
import { checkGraph, describeErrors, parseGraphText } from '../shared/validate.ts';
import { createQueue, readText, writeTextAtomic } from './fsUtil.ts';
import { GRAPH_FILE, ROOT_DIR } from './paths.ts';

const REL = path.relative(ROOT_DIR, GRAPH_FILE).split(path.sep).join('/');
const MAX_BODY = 5 * 1024 * 1024;
const WATCH_DEBOUNCE = 120;

interface Snapshot {
  text: string | undefined;
  hash: string;
  graph: Graph | null;
  errors: string[];
  warnings: string[];
}

class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

const hashOf = (text: string | undefined) => (text === undefined ? 'missing' : createHash('sha1').update(text).digest('hex').slice(0, 16));
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function snapshot(text: string | undefined): Snapshot {
  const hash = hashOf(text);
  if (text === undefined) {
    return { text, hash, graph: null, errors: [`${REL} is missing. Put it back, or restart npm run dev to create it from the seed data.`], warnings: [] };
  }
  const check = parseGraphText(text);
  return check.ok
    ? { text, hash, graph: check.graph, errors: [], warnings: check.warnings }
    : { text, hash, graph: null, errors: check.errors, warnings: check.warnings };
}

async function readSnapshot(): Promise<Snapshot> {
  const first = snapshot(await readText(GRAPH_FILE));
  if (first.graph) return first;
  // An editor may be half-way through writing the file; look again before calling it broken.
  await sleep(250);
  return snapshot(await readText(GRAPH_FILE));
}

function readJsonBody(req: IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_BODY) {
        reject(new HttpError(413, 'The map is too large to save.'));
        req.destroy();
      } else chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(new HttpError(400, 'The request body is not valid JSON.'));
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

/**
 * Only answer the app itself: same-origin requests to a local or explicitly allowed host.
 * Stops other websites (and DNS-rebinding tricks) from reading or overwriting the map.
 */
function checkRequest(req: IncomingMessage, server: ViteDevServer) {
  const host = req.headers.host ?? '';
  const hostname = host.replace(/:\d+$/, '').replace(/^\[|\]$/g, '');
  const allowed = server.config.server.allowedHosts;
  const hostOk =
    allowed === true ||
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    isIP(hostname) !== 0 ||
    (Array.isArray(allowed) && allowed.some((h) => (h.startsWith('.') ? hostname.endsWith(h) || hostname === h.slice(1) : hostname === h)));
  if (!hostOk) throw new HttpError(403, `Host ${host} is not allowed.`);
  const origin = req.headers.origin;
  if (origin) {
    let originHost = '';
    try {
      originHost = new URL(origin).host;
    } catch {
      /* fall through */
    }
    if (originHost !== host) throw new HttpError(403, 'Cross-origin requests are not allowed.');
  }
  if (req.method === 'POST' && !/^application\/json\b/i.test(req.headers['content-type'] ?? '')) {
    throw new HttpError(415, 'Send JSON.');
  }
}

/**
 * Serves data/graph.json to the app and keeps every open tab in sync with it:
 *   GET  /api/graph       → { graph, hash }   (422 with the problems when the file is invalid)
 *   POST /api/graph       ← { graph, baseHash, origin }; 409 when the file changed since baseHash
 *   GET  /api/graph/seed  → { graph }         (the original map, for "Reset to seed data")
 * When the file changes on disk (Claude Code, an editor, git), the new version is pushed
 * to the browser as a `graph:update` event, or `graph:error` when it doesn't validate.
 * The plugin never rewrites the file on its own, so multi-step edits aren't disturbed.
 */
export function graphFilePlugin(): Plugin {
  let server: ViteDevServer;
  let current: Snapshot | null = null;
  const enqueue = createQueue();

  const log = (msg: string, level: 'info' | 'warn' = 'info') => server.config.logger[level](`[graph] ${msg}`, { timestamp: true });

  const broadcast = (snap: Snapshot, origin?: string) => {
    if (snap.graph) {
      const data: GraphUpdatePayload = { graph: snap.graph, hash: snap.hash, origin, warnings: snap.warnings };
      server.ws.send({ type: 'custom', event: 'graph:update', data });
    } else {
      const data: GraphErrorPayload = { hash: snap.hash, errors: snap.errors, message: describeErrors(snap.errors) };
      server.ws.send({ type: 'custom', event: 'graph:error', data });
    }
  };

  const report = (prev: Snapshot | null, next: Snapshot) => {
    if (!next.graph) {
      log(`${REL} has problems; the app keeps showing the last valid version:\n  - ${next.errors.join('\n  - ')}`, 'warn');
      return;
    }
    if (prev?.graph) {
      const diff = diffGraphs(prev.graph, next.graph);
      if (isEmptyDiff(diff)) log(`${REL} changed (formatting only)`);
      else {
        const { title, detail } = describeDiff(diff);
        log(`${REL} changed: ${title} (${detail})`);
      }
    } else {
      log(`${REL} is valid again: ${next.graph.nodes.length} bubbles, ${next.graph.edges.length} connections`);
    }
    if (next.warnings.length) log(`warnings:\n  - ${next.warnings.join('\n  - ')}`, 'warn');
  };

  /** Re-read the file; when it changed behind the app's back, tell every tab. */
  const syncNow = async (): Promise<Snapshot> => {
    const snap = await readSnapshot();
    if (current && snap.text === current.text) return current;
    const prev = current;
    current = snap;
    report(prev, snap);
    broadcast(snap);
    return snap;
  };
  const sync = () => enqueue(syncNow);

  const handle = async (req: IncomingMessage, res: ServerResponse) => {
    const url = (req.url ?? '').split('?')[0];
    checkRequest(req, server);

    if (url === '/api/graph' && req.method === 'GET') {
      const snap = await sync();
      if (!snap.graph) return sendJson(res, 422, { error: describeErrors(snap.errors), errors: snap.errors, hash: snap.hash });
      return sendJson(res, 200, { graph: snap.graph, hash: snap.hash, warnings: snap.warnings });
    }

    if (url === '/api/graph' && req.method === 'POST') {
      const body = (await readJsonBody(req)) as { graph?: unknown; baseHash?: unknown; origin?: unknown } | null;
      const check = checkGraph(body?.graph);
      if (!check.ok) throw new HttpError(400, `The app sent an invalid map: ${describeErrors(check.errors)}`);
      const origin = typeof body?.origin === 'string' ? body.origin.slice(0, 64) : undefined;
      const result = await enqueue(async () => {
        const disk = await syncNow();
        if (disk.hash !== body?.baseHash) {
          return { status: 409, body: { error: `${REL} changed on disk.`, graph: disk.graph, hash: disk.hash, errors: disk.errors } };
        }
        const text = formatGraph(check.graph);
        if (text !== disk.text) {
          await writeTextAtomic(GRAPH_FILE, text);
          current = snapshot(text);
          broadcast(current, origin);
        }
        return { status: 200, body: { hash: current!.hash } };
      });
      return sendJson(res, result.status, result.body);
    }

    if (url === '/api/graph/seed' && req.method === 'GET') return sendJson(res, 200, { graph: buildSeedGraph() });

    throw new HttpError(404, `No API route for ${req.method} ${url}.`);
  };

  return {
    name: 'feature-map:graph-file',
    apply: 'serve',
    // The file isn't a module: this plugin pushes it itself, so stop Vite from reloading the page.
    hotUpdate({ file }) {
      if (path.resolve(file) === GRAPH_FILE) return [];
    },
    async configureServer(s) {
      server = s;
      if ((await readText(GRAPH_FILE)) === undefined) {
        await writeTextAtomic(GRAPH_FILE, formatGraph(buildSeedGraph()));
        log(`created ${REL} from the seed data`);
      }
      current = await readSnapshot();
      if (current.graph) {
        log(`watching ${REL}: ${current.graph.nodes.length} bubbles, ${current.graph.edges.length} connections`);
        if (current.warnings.length) log(`warnings:\n  - ${current.warnings.join('\n  - ')}`, 'warn');
      } else report(null, current);

      s.watcher.add(GRAPH_FILE);
      let timer: ReturnType<typeof setTimeout> | undefined;
      const onFileEvent = (file: string) => {
        if (path.resolve(file) !== GRAPH_FILE) return;
        clearTimeout(timer);
        timer = setTimeout(() => void sync().catch((err) => log(`couldn't read ${REL}: ${(err as Error).message}`, 'warn')), WATCH_DEBOUNCE);
      };
      s.watcher.on('add', onFileEvent);
      s.watcher.on('change', onFileEvent);
      s.watcher.on('unlink', onFileEvent);

      s.middlewares.use((req, res, next) => {
        if (!(req.url ?? '').startsWith('/api/')) return next();
        handle(req, res).catch((err: unknown) => {
          if (err instanceof HttpError) return sendJson(res, err.status, { error: err.message });
          log(`request failed: ${(err as Error).stack ?? err}`, 'warn');
          sendJson(res, 500, { error: (err as Error).message || 'Internal error' });
        });
      });
    },
  };
}
