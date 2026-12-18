import { sanitizeGraph } from './graphOps.ts';
import { ICON_KEYS } from './icons.ts';
import { GraphSchema, type Graph } from './types.ts';

export type GraphCheck =
  | { ok: true; graph: Graph; warnings: string[] }
  | { ok: false; errors: string[]; warnings: string[] };

const TOP_KEYS = new Set(['version', 'updatedAt', 'nodes', 'edges']);
const NODE_KEYS = new Set(['id', 'label', 'size', 'group', 'parent', 'tagline', 'icon', 'description', 'position']);
const EDGE_KEYS = new Set(['id', 'source', 'target', 'kind', 'label']);
const ICONS = new Set<string>(ICON_KEYS);

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const quote = (v: unknown) => (typeof v === 'string' ? `"${v}"` : String(v));

/** "nodes[3] (pr-audit)" or "edges[7] (a → b)", so a message points at the right entry. */
function where(raw: unknown, path: PropertyKey[]): string {
  if (!path.length) return 'file';
  const [list, index, ...rest] = path;
  let out = String(list);
  if (typeof index === 'number') {
    out += `[${index}]`;
    const item = isObject(raw) && Array.isArray(raw[list as string]) ? (raw[list as string] as unknown[])[index] : undefined;
    if (isObject(item)) {
      if (list === 'nodes' && typeof item.id === 'string') out += ` (${item.id})`;
      if (list === 'edges' && typeof item.source === 'string' && typeof item.target === 'string') out += ` (${item.source} → ${item.target})`;
    }
  } else if (index !== undefined) {
    rest.unshift(index);
  }
  return rest.length ? `${out}.${rest.map(String).join('.')}` : out;
}

function cleanMessage(msg: string): string {
  if (/received undefined/.test(msg)) return 'is required';
  return msg.replace(/^Invalid input: /, '').replace(/^Invalid option: /, '');
}

/**
 * Find where JSON syntax goes wrong. JSON.parse's messages differ between engines and
 * sometimes carry no position at all (e.g. for a trailing comma), so scan it ourselves.
 */
function locateJsonError(text: string): { pos: number; message: string } | null {
  let i = 0;
  class Fail {
    constructor(
      public pos: number,
      public message: string,
    ) {}
  }
  const fail = (message: string, pos = i): never => {
    throw new Fail(pos, message);
  };
  const found = () => (i >= text.length ? 'the end of the file' : text[i] === '\n' ? 'a line break' : `'${text[i]}'`);
  const ws = () => {
    while (i < text.length && ' \t\n\r'.includes(text[i])) i++;
  };
  const string = () => {
    const start = i++;
    while (i < text.length) {
      const c = text[i];
      if (c === '"') return void i++;
      if (c === '\\') i += 2;
      else if (c === '\n') fail('Unterminated string (a string cannot span lines)');
      else i++;
    }
    fail('Unterminated string', start);
  };
  const value = (): void => {
    ws();
    const c = text[i];
    if (c === '{') return object();
    if (c === '[') return array();
    if (c === '"') return string();
    const num = /^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?/.exec(text.slice(i, i + 40));
    if (num) return void (i += num[0].length);
    for (const lit of ['true', 'false', 'null']) if (text.startsWith(lit, i)) return void (i += lit.length);
    fail(`Expected a value, found ${found()}`);
  };
  const object = () => {
    i++;
    ws();
    if (text[i] === '}') return void i++;
    for (;;) {
      ws();
      if (text[i] !== '"') fail(text[i] === '}' ? 'Trailing comma before "}"' : `Expected a property name in double quotes, found ${found()}`);
      string();
      ws();
      if (text[i] !== ':') fail(`Expected ":" after the property name, found ${found()}`);
      i++;
      value();
      ws();
      if (text[i] === ',') i++;
      else if (text[i] === '}') return void i++;
      else fail(`Expected "," or "}" after a property value, found ${found()}`);
    }
  };
  const array = () => {
    i++;
    ws();
    if (text[i] === ']') return void i++;
    for (;;) {
      ws();
      if (text[i] === ']') fail('Trailing comma before "]"');
      value();
      ws();
      if (text[i] === ',') i++;
      else if (text[i] === ']') return void i++;
      else fail(`Expected "," or "]" after an array item, found ${found()}`);
    }
  };
  try {
    value();
    ws();
    if (i < text.length) fail(`Unexpected ${found()} after the end of the JSON`);
    return null;
  } catch (err) {
    if (err instanceof Fail) return err;
    throw err;
  }
}

/** Turn a JSON syntax error into "Invalid JSON at line 12, column 5: …". */
function jsonError(text: string, err: Error): string {
  const loc = locateJsonError(text);
  if (!loc) return `Invalid JSON: ${err.message}`;
  const before = text.slice(0, loc.pos);
  const line = before.split('\n').length;
  const column = loc.pos - before.lastIndexOf('\n');
  return `Invalid JSON at line ${line}, column ${column}: ${loc.message}`;
}

/** Validate data/graph.json's text: JSON syntax, then the schema, then the map's rules. */
export function parseGraphText(text: string): GraphCheck {
  if (!text.trim()) return { ok: false, errors: ['The file is empty.'], warnings: [] };
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (err) {
    return { ok: false, errors: [jsonError(text, err as Error)], warnings: [] };
  }
  return checkGraph(raw);
}

/** Validate an already-parsed graph object. */
export function checkGraph(raw: unknown): GraphCheck {
  const errors: string[] = [];
  const warnings: string[] = [];

  const parsed = GraphSchema.safeParse(raw);
  if (!parsed.success) {
    for (const issue of parsed.error.issues.slice(0, 20)) errors.push(`${where(raw, issue.path)}: ${cleanMessage(issue.message)}`);
    return { ok: false, errors, warnings };
  }

  // Fields the app doesn't know are dropped the next time it saves; say so.
  if (isObject(raw)) {
    for (const k of Object.keys(raw)) if (!TOP_KEYS.has(k)) warnings.push(`Unknown top-level field "${k}" will be dropped.`);
    const lists: Array<['nodes' | 'edges', Set<string>]> = [['nodes', NODE_KEYS], ['edges', EDGE_KEYS]];
    for (const [list, known] of lists) {
      (raw[list] as unknown[]).forEach((item, i) => {
        if (!isObject(item)) return;
        for (const k of Object.keys(item)) if (!known.has(k)) warnings.push(`${where(raw, [list, i])}: unknown field "${k}" will be dropped.`);
      });
    }
  }

  const g = parsed.data;
  const byId = new Map<string, (typeof g.nodes)[number]>();
  g.nodes.forEach((n, i) => {
    if (byId.has(n.id)) errors.push(`${where(raw, ['nodes', i])}: duplicate id ${quote(n.id)}; every bubble needs a unique id.`);
    else byId.set(n.id, n);
  });

  const hubs = g.nodes.filter((n) => n.size === 'hub');
  if (hubs.length > 1) errors.push(`There are ${hubs.length} hubs (${hubs.map((h) => h.id).join(', ')}); the map has exactly one.`);
  if (!hubs.length && g.nodes.length) warnings.push('There is no hub bubble (size "hub").');

  const seenEdges = new Set<string>();
  g.edges.forEach((e, i) => {
    const at = where(raw, ['edges', i]);
    const missing = [e.source, e.target].filter((id) => !byId.has(id));
    if (missing.length) {
      errors.push(`${at}: unknown bubble ${missing.map(quote).join(' and ')}.`);
      return;
    }
    if (e.source === e.target) warnings.push(`${at}: connects a bubble to itself; it is ignored.`);
    const pair = [e.source, e.target].sort().join('|');
    if (seenEdges.has(e.id)) warnings.push(`${at}: duplicate connection; only the first is kept.`);
    else if (seenEdges.has(pair)) warnings.push(`${at}: these two bubbles are already connected the other way.`);
    seenEdges.add(e.id);
    seenEdges.add(pair);
  });

  g.nodes.forEach((n, i) => {
    const at = where(raw, ['nodes', i]);
    if (n.icon && !ICONS.has(n.icon)) warnings.push(`${at}: unknown icon ${quote(n.icon)}; a default icon is shown.`);
    if (n.size === 'hub' && n.group !== 'core') warnings.push(`${at}: the hub's group should be "core".`);
    if (n.size !== 'hub' && n.group === 'core') warnings.push(`${at}: group "core" is reserved for the hub.`);
    if (n.parent !== undefined) {
      const parent = byId.get(n.parent);
      if (!parent) errors.push(`${at}: parent ${quote(n.parent)} does not exist.`);
      else if (n.size !== 'minor') warnings.push(`${at}: only sub-features (size "minor") use "parent".`);
      else if (parent.size !== 'major') warnings.push(`${at}: parent ${quote(n.parent)} is not a major feature.`);
    }
    const treeIn = g.edges.find((e) => e.kind === 'tree' && e.target === n.id);
    if (n.size === 'minor') {
      if (!n.parent && !treeIn) warnings.push(`${at}: sub-feature has no "parent" and no tree connection from a major.`);
      else if (n.parent && byId.has(n.parent) && !g.edges.some((e) => e.kind === 'tree' && e.source === n.parent && e.target === n.id))
        warnings.push(`${at}: add a tree connection ${n.parent} → ${n.id}.`);
    }
    if (n.size === 'major' && hubs.length === 1 && !g.edges.some((e) => e.kind === 'tree' && e.source === hubs[0].id && e.target === n.id))
      warnings.push(`${at}: add a tree connection ${hubs[0].id} → ${n.id}.`);
  });

  if (errors.length) return { ok: false, errors, warnings };
  return { ok: true, graph: sanitizeGraph(g), warnings };
}

/** One readable line for toasts and the terminal. */
export function describeErrors(errors: string[], max = 3): string {
  const shown = errors.slice(0, max).join(' · ');
  return errors.length > max ? `${shown} · and ${errors.length - max} more` : shown;
}
