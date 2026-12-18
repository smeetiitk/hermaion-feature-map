import { promises as fs } from 'node:fs';
import { sanitizeGraph } from '../shared/graphOps';
import { withLayout } from '../shared/layout';
import { buildSeedGraph } from '../shared/seed';
import { GraphSchema, type Graph } from '../shared/types';
import { createQueue, readJson, writeJsonAtomic } from './fsUtil';
import { GRAPH_FILE } from './paths';

const enqueue = createQueue();
let cache: Graph | null = null;

async function load(): Promise<Graph> {
  if (cache) return cache;
  const raw = await readJson(GRAPH_FILE);
  if (raw === undefined) {
    const seed = buildSeedGraph();
    await writeJsonAtomic(GRAPH_FILE, seed);
    console.log('[graph] seeded data/graph.json');
    cache = seed;
    return seed;
  }
  const parsed = GraphSchema.safeParse(raw);
  if (!parsed.success) {
    const backup = `${GRAPH_FILE}.invalid-${Date.now()}`;
    await fs.copyFile(GRAPH_FILE, backup);
    console.warn(`[graph] graph.json was invalid; backed it up to ${backup} and re-seeded`);
    const seed = buildSeedGraph();
    await writeJsonAtomic(GRAPH_FILE, seed);
    cache = seed;
    return seed;
  }
  cache = withLayout(sanitizeGraph(parsed.data));
  return cache;
}

export function readGraph(): Promise<Graph> {
  return enqueue(async () => structuredClone(await load()));
}

/** Replace the stored graph (e.g. from the client). Bumps the version. */
export function writeGraph(graph: Graph): Promise<Graph> {
  return enqueue(async () => {
    const current = await load();
    const next: Graph = {
      ...withLayout(sanitizeGraph(graph)),
      version: current.version + 1,
      updatedAt: new Date().toISOString(),
    };
    await writeJsonAtomic(GRAPH_FILE, next);
    cache = next;
    return structuredClone(next);
  });
}

/** Atomic read-modify-write used by Claude's tools. */
export function mutateGraph<R>(fn: (graph: Graph) => { graph: Graph; result: R }): Promise<{ graph: Graph; result: R }> {
  return enqueue(async () => {
    const current = structuredClone(await load());
    const { graph, result } = fn(current);
    const next: Graph = { ...graph, version: current.version + 1, updatedAt: new Date().toISOString() };
    await writeJsonAtomic(GRAPH_FILE, next);
    cache = next;
    return { graph: structuredClone(next), result };
  });
}
